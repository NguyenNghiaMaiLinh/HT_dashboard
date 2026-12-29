import { useRef, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
import { AlertTriangle, CheckCircle2, Layers, Upload, CheckCircle2 as OkIcon } from "lucide-react";
import { uploadFileToDrive } from "../utils/uploadToDrive";

const COLORS = ["#2563eb", "#0d9488", "#d97706"];

export default function OverviewTab({ deptSummary, tasks, onSelectTab, driveConfig }) {
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState(null);

  const allItems = [
    ...tasks.warehouse.map((x) => ({ ...x, dept: "Kho", tab: "warehouse" })),
    ...tasks.production.map((x) => ({ ...x, dept: "Sản xuất", tab: "production" })),
    ...tasks.construction.map((x) => ({ ...x, dept: "Đầu tư – Xây dựng", tab: "construction" })),
  ];

  const totalCount = allItems.length;
  const doneCount = allItems.filter((x) => x.progress === 100).length;
  const blockers = allItems.filter((x) => x.progress < 50);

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
        webhookUrl: driveConfig?.webhookUrl,
        folderId,
      });
      setUploadStatus({
        ok: true,
        message: `Đã lưu ${picked.name} vào Drive (Tổng quan).`,
        url: result.url,
      });
    } catch (err) {
      setUploadStatus({ ok: false, message: err.message });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Tổng quan tiến độ Tuần 52</h2>
          <p className="text-xs text-slate-500">
            Tải file báo cáo tổng hợp lên thư mục Google Drive của công ty
          </p>
        </div>
        <div>
          <input ref={fileInputRef} type="file" className="hidden" onChange={handlePickFile} />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {uploading ? "Đang tải..." : "Upload file tổng quan"}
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
            <OkIcon className="h-4 w-4 shrink-0" />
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
                style={{ width: `${dept.avg}%`, backgroundColor: COLORS[idx % COLORS.length] }}
              />
            </div>
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">
            Biểu đồ tiến độ trung bình các bộ phận (%)
          </h2>
          <p className="mb-4 text-xs text-slate-500">
            Tự động cập nhật khi kéo thanh trượt tiến độ ở các tab
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={deptSummary} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => [`${val}%`, "Tiến độ TB"]} />
                <Bar dataKey="avg" radius={[8, 8, 0, 0]}>
                  {deptSummary.map((entry, idx) => (
                    <Cell key={entry.key} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Trạng thái tổng thể</h2>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
              <span className="text-slate-600">Tổng đầu việc</span>
              <span className="font-semibold">{totalCount}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-emerald-50 p-3 text-emerald-800">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" /> Hoàn thành 100%
              </span>
              <span className="font-semibold">{doneCount}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-amber-50 p-3 text-amber-800">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" /> Dưới 50% / Vướng mắc
              </span>
              <span className="font-semibold">{blockers.length}</span>
            </div>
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
