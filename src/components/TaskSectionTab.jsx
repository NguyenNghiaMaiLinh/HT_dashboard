import { useMemo, useRef, useState } from "react";
import { Download, Plus, Search, Upload, CheckCircle2, AlertCircle } from "lucide-react";
import { exportCsv } from "../utils/exportCsv";
import { uploadFileToDrive } from "../utils/uploadToDrive";

export default function TaskSectionTab({
  section,
  title,
  items,
  onChangeProgress,
  onAddTask,
  inventorySummary,
  driveConfig,
}) {
  const [query, setQuery] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("ALL");
  const [newTitle, setNewTitle] = useState("");
  const [newOwner, setNewOwner] = useState("");
  const [newDeadline, setNewDeadline] = useState("02/01/2027");

  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState(null);

  const owners = useMemo(() => {
    const set = new Set(items.map((x) => x.owner).filter(Boolean));
    return ["ALL", ...Array.from(set)];
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      const matchOwner = ownerFilter === "ALL" || item.owner === ownerFilter;
      const q = query.trim().toLowerCase();
      const matchQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.owner.toLowerCase().includes(q) ||
        (item.note || "").toLowerCase().includes(q);
      return matchOwner && matchQuery;
    });
  }, [items, ownerFilter, query]);

  const avg = items.length
    ? Math.round(items.reduce((sum, x) => sum + x.progress, 0) / items.length)
    : 0;

  const handleCreate = (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddTask(section, {
      id: `${section}-${Date.now()}`,
      code: String(items.length + 1),
      title: newTitle.trim(),
      owner: newOwner.trim() || "Chưa phân công",
      assignees: "—",
      plan: "Cập nhật từ dashboard",
      deadline: newDeadline || "—",
      progress: 0,
      note: "Mới thêm",
    });
    setNewTitle("");
    setNewOwner("");
  };

  const handlePickFile = async (e) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;

    setUploading(true);
    setUploadStatus(null);
    try {
      const folderId =
        driveConfig?.sectionFolders?.[section] || driveConfig?.folderId || "";
      const result = await uploadFileToDrive({
        file: picked,
        section,
        webhookUrl: driveConfig?.webhookUrl,
        folderId,
      });
      setUploadStatus({
        ok: true,
        message: `Đã lưu ${picked.name} vào Drive (${title}).`,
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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-500">
            Tiến độ trung bình: <strong className="text-slate-900">{avg}%</strong> · {items.length} đầu việc
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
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
            {uploading ? "Đang tải..." : "Upload file bộ phận"}
          </button>
          <button
            type="button"
            onClick={() => exportCsv(`huy-thinh-${section}-tuan52.csv`, filtered)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" /> Xuất CSV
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
            <AlertCircle className="h-4 w-4 shrink-0" />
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

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm hạng mục, phụ trách, ghi chú..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>
        <select
          value={ownerFilter}
          onChange={(e) => setOwnerFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          {owners.map((o) => (
            <option key={o} value={o}>
              {o === "ALL" ? "Tất cả phụ trách" : o}
            </option>
          ))}
        </select>
      </div>

      <form
        onSubmit={handleCreate}
        className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-4"
      >
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Thêm hạng mục mới..."
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          value={newOwner}
          onChange={(e) => setNewOwner(e.target.value)}
          placeholder="Người phụ trách..."
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          value={newDeadline}
          onChange={(e) => setNewDeadline(e.target.value)}
          placeholder="Hạn (dd/mm/yyyy)"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Thêm đầu việc
        </button>
      </form>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">STT</th>
                <th className="px-4 py-3">Hạng mục</th>
                <th className="px-4 py-3">Phụ trách</th>
                <th className="px-4 py-3">Hạn</th>
                <th className="px-4 py-3 w-48">Tiến độ</th>
                <th className="px-4 py-3">Ghi chú / Vướng mắc</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-slate-500">{item.code}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{item.title}</td>
                  <td className="px-4 py-3 text-slate-600">{item.owner}</td>
                  <td className="px-4 py-3 text-slate-600">{item.deadline}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={item.progress}
                        onChange={(e) => onChangeProgress(item.id, e.target.value)}
                        className="w-28 accent-blue-600"
                      />
                      <span className="w-10 text-right font-semibold text-slate-800">
                        {item.progress}%
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{item.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {inventorySummary && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-semibold text-slate-900">
            Tóm tắt các sheet tồn kho Tuần 52 (21–25/12/2026)
          </h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Sheet</th>
                  <th className="px-3 py-2">Mã kho</th>
                  <th className="px-3 py-2">ĐVT</th>
                  <th className="px-3 py-2">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {inventorySummary.map((row) => (
                  <tr key={row.sheet}>
                    <td className="px-3 py-2 font-medium">{row.sheet}</td>
                    <td className="px-3 py-2 text-slate-600">{row.warehouse}</td>
                    <td className="px-3 py-2 text-slate-600">{row.unit}</td>
                    <td className="px-3 py-2 text-slate-600">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
