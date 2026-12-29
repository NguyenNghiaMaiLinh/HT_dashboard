import { useEffect, useMemo, useState } from "react";
import { CloudUpload, RotateCcw } from "lucide-react";
import { INITIAL_TASKS, INVENTORY_SUMMARY, REPORT_META } from "./data/week52Data";
import OverviewTab from "./components/OverviewTab";
import TaskSectionTab from "./components/TaskSectionTab";
import DriveModal from "./components/DriveModal";
import { WEBHOOK_KEY, FOLDER_KEY, getSectionFolderMap } from "./utils/uploadToDrive";

const STORAGE_KEY = "huy_thinh_tasks_w52_v1";

const TABS = [
  { key: "overview", label: "1. Tổng quan tiến độ" },
  { key: "warehouse", label: "2. Bộ phận Kho" },
  { key: "production", label: "3. Sản xuất – Nhà máy" },
  { key: "construction", label: "4. Đầu tư – Xây dựng" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("overview");
  const [driveOpen, setDriveOpen] = useState(false);

  const [driveConfig, setDriveConfig] = useState(() => ({
    webhookUrl: localStorage.getItem(WEBHOOK_KEY) || "",
    folderId: localStorage.getItem(FOLDER_KEY) || "",
    sectionFolders: getSectionFolderMap(),
  }));

  const [tasks, setTasks] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : INITIAL_TASKS;
    } catch {
      return INITIAL_TASKS;
    }
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  }, [tasks]);

  const updateProgress = (section, id, progress) => {
    setTasks((prev) => ({
      ...prev,
      [section]: prev[section].map((item) =>
        item.id === id ? { ...item, progress: Number(progress) } : item
      ),
    }));
  };

  const addTask = (section, newTask) => {
    setTasks((prev) => ({
      ...prev,
      [section]: [...prev[section], newTask],
    }));
  };

  const resetData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setTasks(INITIAL_TASKS);
  };

  const deptSummary = useMemo(() => {
    const calc = (list) => ({
      count: list.length,
      avg: list.length
        ? Math.round(list.reduce((sum, x) => sum + x.progress, 0) / list.length)
        : 0,
    });

    const wh = calc(tasks.warehouse);
    const pr = calc(tasks.production);
    const cn = calc(tasks.construction);

    return [
      { key: "warehouse", name: "Kho", ...wh },
      { key: "production", name: "Sản xuất", ...pr },
      { key: "construction", name: "Đầu tư – Xây dựng", ...cn },
    ];
  }, [tasks]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-3">
          <div>
            <h1 className="text-base font-bold text-slate-900">{REPORT_META.company}</h1>
            <p className="text-xs text-slate-500">
              {REPORT_META.period} · Số: {REPORT_META.docNo}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={resetData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Khôi phục gốc
            </button>
            <button
              onClick={() => setDriveOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <CloudUpload className="h-3.5 w-3.5" /> Google Drive
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-6 pb-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                activeTab === t.key
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-6">
        {activeTab === "overview" && (
          <OverviewTab
            deptSummary={deptSummary}
            tasks={tasks}
            onSelectTab={(key) => setActiveTab(key)}
            driveConfig={driveConfig}
          />
        )}
        {activeTab === "warehouse" && (
          <TaskSectionTab
            section="warehouse"
            title="Bộ phận Kho"
            items={tasks.warehouse}
            onChangeProgress={(id, val) => updateProgress("warehouse", id, val)}
            onAddTask={addTask}
            inventorySummary={INVENTORY_SUMMARY}
            driveConfig={driveConfig}
          />
        )}
        {activeTab === "production" && (
          <TaskSectionTab
            section="production"
            title="Sản xuất – Nhà máy"
            items={tasks.production}
            onChangeProgress={(id, val) => updateProgress("production", id, val)}
            onAddTask={addTask}
            driveConfig={driveConfig}
          />
        )}
        {activeTab === "construction" && (
          <TaskSectionTab
            section="construction"
            title="Đầu tư – Xây dựng"
            items={tasks.construction}
            onChangeProgress={(id, val) => updateProgress("construction", id, val)}
            onAddTask={addTask}
            driveConfig={driveConfig}
          />
        )}
      </main>

      {driveOpen && (
        <DriveModal
          onClose={() => setDriveOpen(false)}
          onSaved={(cfg) => setDriveConfig(cfg)}
        />
      )}
    </div>
  );
}
