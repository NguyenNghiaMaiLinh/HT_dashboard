import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  PieChart,
  Pie,
  Legend,
  AreaChart,
  Area,
} from "recharts";
import { AlertTriangle, CheckCircle2, Download, Layers, Upload } from "lucide-react";
import { uploadFileToDrive } from "../utils/uploadToDrive";
import { exportReport } from "../utils/exportCsv";

const DEPT_COLORS = ["#2563eb", "#0d9488", "#d97706"];

const UPLOAD_TYPE_OPTIONS = [
  { value: "all", label: "Mọi loại file", accept: "*/*" },
  {
    value: "excel",
    label: "Excel (.xlsx, .xls)",
    accept:
      ".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel",
  },
  { value: "csv", label: "CSV (.csv)", accept: ".csv,text/csv" },
  { value: "pdf", label: "PDF (.pdf)", accept: ".pdf,application/pdf" },
  {
    value: "word",
    label: "Word (.docx, .doc)",
    accept:
      ".docx,.doc,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  { value: "image", label: "Ảnh (.png, .jpg, .webp)", accept: "image/*" },
];

const DOWNLOAD_FORMAT_OPTIONS = [
  { value: "csv", label: "Tải CSV (.csv)" },
  { value: "xls", label: "Tải Excel (.xls)" },
  { value: "json", label: "Tải JSON (.json)" },
  { value: "txt", label: "Tải TXT (.txt)" },
];

function getProgressColor(progress) {
  if (progress >= 100) return "#16a34a";
  if (progress >= 50) return "#2563eb";
  return "#e11d48";
}

function useContainerSize(defaultHeight = 280) {
  const [ref, setRef] = useState(null);
  const [size, setSize] = useState({ width: 0, height: defaultHeight });

  useEffect(() => {
    if (!ref) return;
    const update = () => {
      const rect = ref.getBoundingClientRect();
      setSize({
        width: Math.max(240, Math.floor(rect.width)),
        height: Math.max(180, Math.floor(rect.height || defaultHeight)),
      });
    };
    update();

    const ro = new ResizeObserver(update);
    ro.observe(ref);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [ref, defaultHeight]);

  return [setRef, size];
}

export default function OverviewTab({
  deptSummary,
  tasks,
  tasksByWeek = {},
  onSelectTab,
  driveConfig,
  selectedWeek,
  weekOptions,
  onChangeWeek,
}) {
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState(null);
  const [chartDeptFilter, setChartDeptFilter] = useState("ALL");
  const [uploadType, setUploadType] = useState("all");
  const [downloadFormat, setDownloadFormat] = useState("csv");

  const [deptBarRef, deptBarSize] = useContainerSize(288);
  const [pieRef, pieSize] = useContainerSize(208);
  const [taskBarRef, taskBarSize] = useContainerSize(320);
  const [areaRef, areaSize] = useContainerSize(320);

  const activeAccept = useMemo(
    () => UPLOAD_TYPE_OPTIONS.find((opt) => opt.value === uploadType)?.accept || "*/*",
    [uploadType]
  );

  const allItems = useMemo(
    () => [
      ...(tasks.warehouse || []).map((x) => ({
        ...x,
        code: x.code || "KHO",
        dept: "Kho",
        deptKey: "warehouse",
        tab: "warehouse",
      })),
      ...(tasks.production || []).map((x) => ({
        ...x,
        code: x.code || "SX",
        dept: "Sản xuất",
        deptKey: "production",
        tab: "production",
      })),
      ...(tasks.construction || []).map((x) => ({
        ...x,
        code: x.code || "XD",
        dept: "Đầu tư – Xây dựng",
        deptKey: "construction",
        tab: "construction",
      })),
    ],
    [tasks]
  );

  const totalCount = allItems.length;
  const doneCount = allItems.filter((x) => x.progress === 100).length;
  const midCount = allItems.filter((x) => x.progress >= 50 && x.progress < 100).length;
  const blockers = allItems.filter((x) => x.progress < 50);

  const statusPieData = useMemo(
    () => [
      { name: "Hoàn thành 100%", value: doneCount, color: "#16a34a" },
      { name: "Đang làm (50–99%)", value: midCount, color: "#2563eb" },
      { name: "Dưới 50% / Vướng mắc", value: blockers.length, color: "#e11d48" },
    ],
    [doneCount, midCount, blockers.length]
  );

  const taskBarData = useMemo(() => {
    const source =
      chartDeptFilter === "ALL"
        ? allItems
        : allItems.filter((item) => item.deptKey === chartDeptFilter);

    return [...source]
      .sort((a, b) => a.progress - b.progress)
      .slice(0, 12)
      .map((item) => ({
        name: item.title.length > 26 ? `${item.title.slice(0, 26)}…` : item.title,
        fullTitle: item.title,
        dept: item.dept,
        progress: Number(item.progress) || 0,
      }));
  }, [allItems, chartDeptFilter]);

  const weeklyTrendData = useMemo(() => {
    const avgList = (list = []) =>
      list.length
        ? Math.round(list.reduce((s, x) => s + (Number(x.progress) || 0), 0) / list.length)
        : 0;

    return Object.keys(tasksByWeek || {})
      .sort()
      .map((weekKey) => {
        const w = tasksByWeek[weekKey] || {};
        const wh = avgList(w.warehouse);
        const pr = avgList(w.production);
        const cn = avgList(w.construction);
        return {
          week: weekKey,
          warehouse: wh,
          production: pr,
          construction: cn,
          avgAll: Math.round((wh + pr + cn) / 3),
        };
      });
  }, [tasksByWeek]);

  const handlePickFile = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;

    setUploading(true);
    setUploadStatus(null);
    try {
      const folderId = driveConfig?.sectionFolders?.overview || driveConfig?.folderId || "";
      const result = await uploadFileToDrive({
        file: picked,
        section: "overview",
        weekKey: selectedWeek,
        webhookUrl: driveConfig?.webhookUrl,
        folderId,
      });
      setUploadStatus({
        ok: true,
        message: `Đã lưu ${picked.name} vào Drive (Tổng quan · ${selectedWeek}).`,
        url: result.url,
      });
    } catch (err) {
      setUploadStatus({ ok: false, message: err.message });
    } finally {
      setUploading(false);
    }
  };

  const handleDownloadOverview = () => {
    const rows = allItems.map((item, idx) => ({
      code: `${item.dept} #${item.code || idx + 1}`,
      title: item.title,
      owner: item.owner,
      assignees: item.assignees || "—",
      deadline: item.deadline,
      progress: item.progress,
      note: item.note,
    }));
    exportReport(downloadFormat, `huy-thinh-tong-quan-${selectedWeek}`, rows, {
      section: "overview",
      weekKey: selectedWeek,
      deptSummary,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Tổng quan tiến độ theo tuần</h2>
          <p className="text-xs text-slate-500">
            Tải file báo cáo tổng hợp lên thư mục Google Drive hoặc tải báo cáo xuống máy
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedWeek}
            onChange={(e) => onChangeWeek(e.target.value)}
            aria-label="Chọn tuần"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700"
          >
            {weekOptions.map((w) => (
              <option key={w.key} value={w.key}>
                {w.label}
              </option>
            ))}
          </select>

          <select
            value={uploadType}
            onChange={(e) => setUploadType(e.target.value)}
            aria-label="Chọn loại file upload"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700"
          >
            {UPLOAD_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <input
            ref={fileInputRef}
            type="file"
            accept={activeAccept}
            className="hidden"
            onChange={handlePickFile}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {uploading ? "Đang tải..." : "Upload file tổng quan"}
          </button>

          <select
            value={downloadFormat}
            onChange={(e) => setDownloadFormat(e.target.value)}
            aria-label="Chọn loại file tải xuống"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700"
          >
            {DOWNLOAD_FORMAT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleDownloadOverview}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" /> Tải xuống
          </button>
        </div>
      </div>

      {uploadStatus && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-sm ${
            uploadStatus.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {uploadStatus.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{uploadStatus.message}</span>
          {uploadStatus.url && (
            <a
              href={uploadStatus.url}
              target="_blank"
              rel="noreferrer"
              className="ml-auto font-medium underline"
            >
              Mở trên Drive
            </a>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {deptSummary.map((dept, idx) => (
          <button
            key={dept.key}
            onClick={() => onSelectTab(dept.key)}
            className="rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-blue-400"
          >
            <div className="flex items-center justify-between text-sm text-slate-500">
              <span>{dept.name}</span>
              <Layers className="h-4 w-4 text-slate-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-bold text-slate-900">{dept.avg}%</span>
              <span className="text-xs text-slate-500">({dept.count} hạng mục)</span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${dept.avg}%`, backgroundColor: DEPT_COLORS[idx % DEPT_COLORS.length] }}
              />
            </div>
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">
            Tiến độ trung bình các bộ phận (%)
          </h2>
          <p className="mb-4 text-xs text-slate-500">
            Tự động cập nhật khi kéo thanh trượt tiến độ ở các tab
          </p>
          <div ref={deptBarRef} className="h-72 w-full min-w-0">
            {deptBarSize.width > 0 && (
              <BarChart
                width={deptBarSize.width}
                height={deptBarSize.height}
                data={deptSummary}
                margin={{ top: 10, right: 20, left: 0, bottom: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => [`${val}%`, "Tiến độ TB"]} />
                <Bar dataKey="avg" radius={[8, 8, 0, 0]} isAnimationActive={false}>
                  {deptSummary.map((entry, idx) => (
                    <Cell key={entry.key} fill={DEPT_COLORS[idx % DEPT_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Phân bổ trạng thái ({totalCount} việc)
          </h2>
          <div ref={pieRef} className="mt-2 h-52 w-full min-w-0">
            {pieSize.width > 0 && (
              <PieChart width={pieSize.width} height={pieSize.height}>
                <Pie
                  data={statusPieData}
                  dataKey="value"
                  nameKey="name"
                  cx={pieSize.width / 2}
                  cy={pieSize.height / 2 - 10}
                  innerRadius={44}
                  outerRadius={70}
                  paddingAngle={3}
                  isAnimationActive={false}
                >
                  {statusPieData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(val) => [`${val} hạng mục`, "Số lượng"]} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            )}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-800">
              <div className="font-bold">{doneCount}</div>
              <div>100%</div>
            </div>
            <div className="rounded-lg bg-blue-50 p-2 text-blue-800">
              <div className="font-bold">{midCount}</div>
              <div>50–99%</div>
            </div>
            <div className="rounded-lg bg-rose-50 p-2 text-rose-800">
              <div className="font-bold">{blockers.length}</div>
              <div>&lt;50%</div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Top hạng mục cần ưu tiên (thấp nhất trước)
              </h2>
              <p className="text-xs text-slate-500">Hiển thị tối đa 12 hạng mục</p>
            </div>
            <select
              value={chartDeptFilter}
              onChange={(e) => setChartDeptFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="ALL">Tất cả bộ phận</option>
              <option value="warehouse">Kho</option>
              <option value="production">Sản xuất</option>
              <option value="construction">Đầu tư – Xây dựng</option>
            </select>
          </div>
          <div ref={taskBarRef} className="mt-4 h-80 w-full min-w-0">
            {taskBarSize.width > 0 && (
              <BarChart
                width={taskBarSize.width}
                height={taskBarSize.height}
                data={taskBarData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={155} tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(val) => [`${val}%`, "Tiến độ"]}
                  labelFormatter={(_, payload) => {
                    const row = payload?.[0]?.payload;
                    return row ? `${row.fullTitle} (${row.dept})` : "";
                  }}
                />
                <Bar dataKey="progress" radius={[0, 6, 6, 0]} isAnimationActive={false}>
                  {taskBarData.map((entry, idx) => (
                    <Cell key={`${entry.fullTitle}-${idx}`} fill={getProgressColor(entry.progress)} />
                  ))}
                </Bar>
              </BarChart>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Xu hướng tiến độ trung bình qua các tuần
          </h2>
          <p className="text-xs text-slate-500">
            So sánh Kho, Sản xuất, Đầu tư – Xây dựng và trung bình chung
          </p>
          <div ref={areaRef} className="mt-4 h-80 w-full min-w-0">
            {areaSize.width > 0 && (
              <AreaChart
                width={areaSize.width}
                height={areaSize.height}
                data={weeklyTrendData}
                margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="week" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => [`${val}%`, "Tiến độ"]} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="avgAll"
                  name="TB chung"
                  stroke="#0f172a"
                  fill="#94a3b8"
                  fillOpacity={0.22}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="warehouse"
                  name="Kho"
                  stroke="#2563eb"
                  fill="#2563eb"
                  fillOpacity={0.14}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="production"
                  name="Sản xuất"
                  stroke="#0d9488"
                  fill="#0d9488"
                  fillOpacity={0.14}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="construction"
                  name="Đầu tư – Xây dựng"
                  stroke="#d97706"
                  fill="#d97706"
                  fillOpacity={0.14}
                  isAnimationActive={false}
                />
              </AreaChart>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-semibold text-slate-900">
          Danh sách hạng mục dưới 50% / cần theo dõi ({blockers.length})
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Bộ phận</th>
                <th className="px-3 py-2">Hạng mục</th>
                <th className="px-3 py-2">Phụ trách</th>
                <th className="px-3 py-2">Hạn</th>
                <th className="px-3 py-2">Tiến độ</th>
                <th className="px-3 py-2">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {blockers.map((item) => (
                <tr key={`${item.dept}-${item.id}`} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-medium text-slate-700">{item.dept}</td>
                  <td className="px-3 py-2 font-medium text-slate-900">{item.title}</td>
                  <td className="px-3 py-2 text-slate-600">{item.owner}</td>
                  <td className="px-3 py-2 text-slate-600">{item.deadline}</td>
                  <td className="px-3 py-2">
                    <span className="rounded bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
                      {item.progress}%
                    </span>
                  </td>
                  <td className="px-3 py-2 text-slate-600">{item.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
