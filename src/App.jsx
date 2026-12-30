import { useEffect, useMemo, useState } from "react";
import { CloudDownload, RotateCcw, Save, Cloud } from "lucide-react";
import OverviewTab from "./components/OverviewTab";
import TaskSectionTab from "./components/TaskSectionTab";
import {
  buildWeekOptions,
  getIsoWeekInfo,
  parseWeekKey,
} from "./utils/weekCalendar";

const STORAGE_KEY = "huy_thinh_tasks_by_week_v1";
const EMPTY_WEEK = {
  warehouse: [],
  production: [],
  construction: [],
};

const DEFAULT_DRIVE_CONFIG = {
  webhookUrl:
    import.meta.env.VITE_DRIVE_WEBHOOK_URL ||
    import.meta.env.VITE_GAS_WEB_APP_URL ||
    "",
  folderId: import.meta.env.VITE_DRIVE_FOLDER_ID || "",
  sectionFolders: {
    overview: import.meta.env.VITE_DRIVE_FOLDER_OVERVIEW || "",
    warehouse: import.meta.env.VITE_DRIVE_FOLDER_WAREHOUSE || "",
    production: import.meta.env.VITE_DRIVE_FOLDER_PRODUCTION || "",
    construction: import.meta.env.VITE_DRIVE_FOLDER_CONSTRUCTION || "",
  },
};

const INITIAL_SEED_TASKS = {
  warehouse: [
    {
      id: "wh-1",
      code: "1",
      title: "Kiểm kê tồn kho nguyên liệu & bao bì đầu tuần",
      owner: "Thủ kho",
      assignees: "Kho",
      plan: "Đối chiếu sổ sách & thực tế",
      deadline: "04/01/2027",
      progress: 80,
      note: "Còn đối soát lô bao bì mới",
    },
  ],
  production: [
    {
      id: "pr-1",
      code: "1",
      title: "Vận hành lò đốt & kiểm tra nhiệt độ buồng đốt",
      owner: "Tổ trưởng SX",
      assignees: "Vận hành",
      plan: "Ghi log ca trực liên tục",
      deadline: "04/01/2027",
      progress: 70,
      note: "Ổn định thông số",
    },
  ],
  construction: [
    {
      id: "cn-1",
      code: "1",
      title: "Rà soát hồ sơ nghiệm thu & tiến độ hạng mục phụ trợ",
      owner: "Ban ĐTXD",
      assignees: "Nhà thầu",
      plan: "Cập nhật biên bản tuần",
      deadline: "05/01/2027",
      progress: 40,
      note: "Chờ bổ sung chứng chỉ vật liệu",
    },
  ],
};

function hasWeekItems(weekObj) {
  if (!weekObj || typeof weekObj !== "object") return false;
  return (
    (weekObj.warehouse?.length || 0) +
      (weekObj.production?.length || 0) +
      (weekObj.construction?.length || 0) >
    0
  );
}

function normalizeWeekObj(weekObj) {
  return {
    warehouse: Array.isArray(weekObj?.warehouse) ? weekObj.warehouse : [],
    production: Array.isArray(weekObj?.production) ? weekObj.production : [],
    construction: Array.isArray(weekObj?.construction) ? weekObj.construction : [],
  };
}

function loadInitialTasksByWeek(defaultWeekKey) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && Object.keys(parsed).length > 0) {
        const cleaned = {};
        for (const [k, v] of Object.entries(parsed)) {
          cleaned[k] = normalizeWeekObj(v);
        }
        return cleaned;
      }
    }
  } catch {
    // bỏ qua lỗi đọc localStorage
  }

  return {
    [defaultWeekKey]: normalizeWeekObj(INITIAL_SEED_TASKS),
  };
}

function jsonpRequest(url, params = {}, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const callbackName = `__ht_jsonp_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2)}`;
    const query = new URLSearchParams({ ...params, callback: callbackName });
    const fullUrl = `${url}${url.includes("?") ? "&" : "?"}${query.toString()}`;

    const script = document.createElement("script");
    let settled = false;

    const cleanup = () => {
      if (script.parentNode) script.parentNode.removeChild(script);
      delete window[callbackName];
    };

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("Hết thời gian chờ phản hồi từ Google Apps Script."));
    }, timeoutMs);

    window[callbackName] = (data) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      resolve(data);
    };

    script.src = fullUrl;
    script.async = true;
    script.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      reject(new Error("Không thể kết nối JSONP tới Google Apps Script."));
    };

    document.body.appendChild(script);
  });
}

export default function App() {
  const currentIso = useMemo(() => getIsoWeekInfo(), []);

  const [activeTab, setActiveTab] = useState("overview");
  const [tasksByWeek, setTasksByWeek] = useState(() =>
    loadInitialTasksByWeek(currentIso.key)
  );
  const [selectedWeek, setSelectedWeek] = useState(() => {
    const opts = buildWeekOptions(
      loadInitialTasksByWeek(currentIso.key),
      currentIso.year
    );
    if (opts.some((w) => w.key === currentIso.key)) return currentIso.key;
    return opts[opts.length - 1]?.key || currentIso.key;
  });

  const [driveUrl, setDriveUrl] = useState("");
  const [syncMessage, setSyncMessage] = useState("");
  const [syncError, setSyncError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingDrive, setLoadingDrive] = useState(false);

  const selectedYear = useMemo(() => {
    const parsed = parseWeekKey(selectedWeek);
    return parsed?.year || currentIso.year;
  }, [selectedWeek, currentIso.year]);

  const weekOptions = useMemo(
    () => buildWeekOptions(tasksByWeek, selectedYear),
    [tasksByWeek, selectedYear]
  );

  const selectedWeekLabel = useMemo(() => {
    const found = weekOptions.find((w) => w.key === selectedWeek);
    return found?.label || selectedWeek;
  }, [weekOptions, selectedWeek]);

  // Lưu localStorage mỗi khi tasksByWeek đổi
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasksByWeek));
    } catch {
      // bỏ qua nếu quota đầy
    }
  }, [tasksByWeek]);

  // Lấy dữ liệu tuần đang chọn; nếu tuần đó trống thì fallback sang tuần gần nhất có dữ liệu
  const currentTasks = useMemo(() => {
    const direct = tasksByWeek?.[selectedWeek];
    if (hasWeekItems(direct)) {
      return normalizeWeekObj(direct);
    }

    const keysWithData = Object.keys(tasksByWeek || {})
      .filter((k) => hasWeekItems(tasksByWeek[k]))
      .sort()
      .reverse();

    if (keysWithData.length > 0) {
      return normalizeWeekObj(tasksByWeek[keysWithData[0]]);
    }

    return normalizeWeekObj(direct || EMPTY_WEEK);
  }, [tasksByWeek, selectedWeek]);

  const isFallbackWeek = useMemo(() => {
    const direct = tasksByWeek?.[selectedWeek];
    if (hasWeekItems(direct)) return false;
    return Object.keys(tasksByWeek || {}).some((k) => hasWeekItems(tasksByWeek[k]));
  }, [tasksByWeek, selectedWeek]);

  const deptSummary = useMemo(() => {
    const calc = (key, name) => {
      const list = currentTasks[key] || [];
      const count = list.length;
      const avg = count
        ? Math.round(
            list.reduce((sum, item) => sum + (Number(item.progress) || 0), 0) /
              count
          )
        : 0;
      return { key, name, count, avg };
    };
    return [
      calc("warehouse", "Kho"),
      calc("production", "Sản xuất – Nhà máy"),
      calc("construction", "Đầu tư – Xây dựng"),
    ];
  }, [currentTasks]);

  const mergeRemoteTasksByWeek = (remoteMap) => {
    if (!remoteMap || typeof remoteMap !== "object") return 0;
    let mergedCount = 0;

    setTasksByWeek((prev) => {
      const next = { ...prev };
      for (const [wk, val] of Object.entries(remoteMap)) {
        const normalized = normalizeWeekObj(val);
        if (hasWeekItems(normalized)) {
          next[wk] = normalized;
          mergedCount += 1;
        } else if (!next[wk]) {
          next[wk] = EMPTY_WEEK;
        }
      }
      return next;
    });

    return mergedCount;
  };

  const handleLoadFromDrive = async (isAuto = false) => {
    const webhookUrl = DEFAULT_DRIVE_CONFIG.webhookUrl;
    if (!webhookUrl) {
      if (!isAuto) setSyncError("Chưa cấu hình VITE_DRIVE_WEBHOOK_URL.");
      return;
    }

    setLoadingDrive(true);
    if (!isAuto) setSyncError("");
    try {
      const res = await jsonpRequest(webhookUrl, {
        action: "load_tasks",
        weekKey: selectedWeek,
      });

      if (res?.url) setDriveUrl(res.url);

      const remoteMap =
        res?.tasksByWeek ||
        (res?.data && typeof res.data === "object" ? res.data : null);

      const mergedWeeks = mergeRemoteTasksByWeek(remoteMap);

      if (mergedWeeks > 0) {
        setSyncMessage(
          `${
            isAuto ? "Đã tự động đồng bộ" : "Đã tải"
          } dữ liệu (${mergedWeeks} tuần) từ Drive.`
        );
        setSyncError("");
      } else if (!isAuto) {
        setSyncMessage(
          `Drive chưa có dữ liệu đầu việc cho ${selectedWeek} (giữ nguyên dữ liệu hiện tại).`
        );
      }
    } catch (err) {
      if (!isAuto) {
        setSyncError(`Lỗi tải từ Drive: ${err.message}`);
      }
    } finally {
      setLoadingDrive(false);
    }
  };

  // Tự động đồng bộ 1 lần khi mở app (chỉ merge tuần có dữ liệu, không ghi đè rỗng)
  useEffect(() => {
    handleLoadFromDrive(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveToDrive = async () => {
    const webhookUrl = DEFAULT_DRIVE_CONFIG.webhookUrl;
    if (!webhookUrl) {
      setSyncError("Chưa cấu hình VITE_DRIVE_WEBHOOK_URL.");
      return;
    }

    setSaving(true);
    setSyncError("");
    try {
      const payload = {
        action: "save_tasks",
        weekKey: selectedWeek,
        folderId: DEFAULT_DRIVE_CONFIG.folderId,
        tasksByWeek,
      };

      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
      });

      let data = null;
      try {
        data = await res.json();
      } catch {
        data = { ok: res.ok };
      }

      if (data?.url) setDriveUrl(data.url);
      setSyncMessage(`Đã lưu tiến độ (${selectedWeek}) lên Google Drive.`);
    } catch (err) {
      setSyncError(`Lỗi lưu Drive: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleChangeProgress = (taskId, nextProgress) => {
    const numeric = Math.max(0, Math.min(100, Number(nextProgress) || 0));

    setTasksByWeek((prev) => {
      const sourceWeek = hasWeekItems(prev[selectedWeek])
        ? prev[selectedWeek]
        : currentTasks;

      const updatedWeek = {};
      for (const sec of ["warehouse", "production", "construction"]) {
        updatedWeek[sec] = (sourceWeek[sec] || []).map((item) =>
          item.id === taskId ? { ...item, progress: numeric } : item
        );
      }

      return {
        ...prev,
        [selectedWeek]: updatedWeek,
      };
    });
  };

  const handleAddTask = (section, newTask) => {
    setTasksByWeek((prev) => {
      const baseWeek = hasWeekItems(prev[selectedWeek])
        ? normalizeWeekObj(prev[selectedWeek])
        : normalizeWeekObj(currentTasks);

      const list = baseWeek[section] || [];
      return {
        ...prev,
        [selectedWeek]: {
          ...baseWeek,
          [section]: [...list, newTask],
        },
      };
    });
  };

  const handleResetSeed = () => {
    setTasksByWeek((prev) => ({
      ...prev,
      [selectedWeek]: normalizeWeekObj(INITIAL_SEED_TASKS),
    }));
    setSyncMessage(`Đã khôi phục dữ liệu mẫu cho ${selectedWeek}.`);
    setSyncError("");
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              CÔNG TY TNHH THƯƠNG MẠI HUY THỊNH
            </h1>
            <p className="text-xs text-slate-500">
              {selectedWeekLabel} · Mã tuần: {selectedWeek}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loadingDrive}
              onClick={() => handleLoadFromDrive(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <CloudDownload className="h-4 w-4" />
              {loadingDrive ? "Đang tải..." : "Tải từ Drive"}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={handleSaveToDrive}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Đang lưu..." : "Lưu tiến độ"}
            </button>

            <button
              type="button"
              onClick={handleResetSeed}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" /> Khôi phục gốc
            </button>

            {driveUrl && (
              <a
                href={driveUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Cloud className="h-4 w-4" /> Google Drive
              </a>
            )}
          </div>
        </div>

        <nav className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-3">
          {[
            { id: "overview", label: "1. Tổng quan tiến độ" },
            { id: "warehouse", label: "2. Bộ phận Kho" },
            { id: "production", label: "3. Sản xuất – Nhà máy" },
            { id: "construction", label: "4. Đầu tư – Xây dựng" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === tab.id
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-6">
        {syncMessage && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
            <span>{syncMessage}</span>
            {driveUrl && (
              <a
                href={driveUrl}
                target="_blank"
                rel="noreferrer"
                className="font-medium underline"
              >
                Mở file JSON trên Drive
              </a>
            )}
          </div>
        )}

        {syncError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
            {syncError}
          </div>
        )}

        {isFallbackWeek && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
            Tuần <strong>{selectedWeek}</strong> chưa có dữ liệu riêng — đang hiển thị tạm dữ liệu
            từ tuần gần nhất có dữ liệu. Khi bạn thêm/sửa hoặc bấm <strong>Lưu tiến độ</strong>, hệ
            thống sẽ lưu vào <strong>{selectedWeek}</strong>.
          </div>
        )}

        {activeTab === "overview" && (
          <OverviewTab
            deptSummary={deptSummary}
            tasks={currentTasks}
            tasksByWeek={tasksByWeek}
            onSelectTab={setActiveTab}
            driveConfig={DEFAULT_DRIVE_CONFIG}
            selectedWeek={selectedWeek}
            weekOptions={weekOptions}
            onChangeWeek={setSelectedWeek}
          />
        )}

        {activeTab === "warehouse" && (
          <TaskSectionTab
            section="warehouse"
            title="Bộ phận Kho"
            items={currentTasks.warehouse || []}
            onChangeProgress={handleChangeProgress}
            onAddTask={handleAddTask}
            driveConfig={DEFAULT_DRIVE_CONFIG}
            selectedWeek={selectedWeek}
            weekOptions={weekOptions}
            onChangeWeek={setSelectedWeek}
          />
        )}

        {activeTab === "production" && (
          <TaskSectionTab
            section="production"
            title="Sản xuất – Nhà máy"
            items={currentTasks.production || []}
            onChangeProgress={handleChangeProgress}
            onAddTask={handleAddTask}
            driveConfig={DEFAULT_DRIVE_CONFIG}
            selectedWeek={selectedWeek}
            weekOptions={weekOptions}
            onChangeWeek={setSelectedWeek}
          />
        )}

        {activeTab === "construction" && (
          <TaskSectionTab
            section="construction"
            title="Đầu tư – Xây dựng"
            items={currentTasks.construction || []}
            onChangeProgress={handleChangeProgress}
            onAddTask={handleAddTask}
            driveConfig={DEFAULT_DRIVE_CONFIG}
            selectedWeek={selectedWeek}
            weekOptions={weekOptions}
            onChangeWeek={setSelectedWeek}
          />
        )}
      </main>
    </div>
  );
}
