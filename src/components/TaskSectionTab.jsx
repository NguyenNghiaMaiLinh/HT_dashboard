import { useMemo, useRef, useState } from "react";
import { Download, Plus, Search, Upload, CheckCircle2, AlertCircle } from "lucide-react";
import { exportReport } from "../utils/exportCsv";
import { uploadFileToDrive } from "../utils/uploadToDrive";

const UPLOAD_TYPE_OPTIONS = [
  { value: "all", label: "Mọi loại file", accept: "*/*" },
  {
    value: "excel",
    label: "Excel (.xlsx, .xls)",
    accept:
      ".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel",
  },
  { value: "csv", label: "CSV (.csv)", accept: ".csv,text/csv" },
  { value: "json", label: "JSON (.json)", accept: ".json,application/json" },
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

function parseCsvLine(line, delimiter = ",") {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseImportedTasks(text, fileName, section, selectedWeek, baseCount) {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".json")) {
    const parsed = JSON.parse(text);
    const rawList = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.[section])
        ? parsed[section]
        : Array.isArray(parsed?.tasksByWeek?.[selectedWeek]?.[section])
          ? parsed.tasksByWeek[selectedWeek][section]
          : [];

    return rawList
      .filter((row) => row && (row.title || row["Hạng mục"]))
      .map((row, idx) => ({
        id: `${section}-${selectedWeek}-${Date.now()}-${idx}`,
        code: String(row.code || row.STT || baseCount + idx + 1),
        title: String(row.title || row["Hạng mục"]).trim(),
        owner: String(row.owner || row["Phụ trách"] || "Chưa phân công").trim(),
        assignees: String(row.assignees || row["Thực hiện"] || "—").trim(),
        plan: String(row.plan || "Import từ JSON").trim(),
        deadline: String(row.deadline || row["Hạn"] || "—").trim(),
        progress: Math.max(0, Math.min(100, Number(row.progress ?? row["Tiến độ (%)"] ?? 0) || 0)),
        note: String(row.note || row["Ghi chú"] || "Import từ file").trim(),
      }));
  }

  if (lower.endsWith(".csv")) {
    const cleanText = text.replace(/^\uFEFF/, "");
    const lines = cleanText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return [];

    const firstCells = parseCsvLine(lines[0]);
    const delimiter = lines[0].includes(";") && !lines[0].includes(",") ? ";" : ",";
    const normalizedHeaders = firstCells.map((h) => h.toLowerCase());
    const hasHeader =
      normalizedHeaders.some((h) => h.includes("hạng mục") || h.includes("title")) ||
      normalizedHeaders.some((h) => h.includes("tiến độ") || h.includes("progress"));

    const dataLines = hasHeader ? lines.slice(1) : lines;

    return dataLines
      .map((line, idx) => {
        const cols = parseCsvLine(line, delimiter);
        const title = hasHeader
          ? cols[
              normalizedHeaders.findIndex(
                (h) => h.includes("hạng mục") || h.includes("title")
              )
            ] || cols[1]
          : cols[1] || cols[0];

        if (!title) return null;

        const codeIdx = normalizedHeaders.findIndex((h) => h === "stt" || h === "code");
        const ownerIdx = normalizedHeaders.findIndex(
          (h) => h.includes("phụ trách") || h.includes("owner")
        );
        const assigneesIdx = normalizedHeaders.findIndex(
          (h) => h.includes("thực hiện") || h.includes("assignees")
        );
        const deadlineIdx = normalizedHeaders.findIndex(
          (h) => h.includes("hạn") || h.includes("deadline")
        );
        const progressIdx = normalizedHeaders.findIndex(
          (h) => h.includes("tiến độ") || h.includes("progress")
        );
        const noteIdx = normalizedHeaders.findIndex(
          (h) => h.includes("ghi chú") || h.includes("note")
        );

        const rawProgress = hasHeader && progressIdx >= 0 ? cols[progressIdx] : cols[5];
        const numericProgress = Number(String(rawProgress ?? 0).replace(/[^\d.-]/g, ""));

        return {
          id: `${section}-${selectedWeek}-${Date.now()}-${idx}`,
          code:
            hasHeader && codeIdx >= 0 && cols[codeIdx]
              ? cols[codeIdx]
              : String(baseCount + idx + 1),
          title: String(title).trim(),
          owner:
            (hasHeader && ownerIdx >= 0 ? cols[ownerIdx] : cols[2]) || "Chưa phân công",
          assignees:
            (hasHeader && assigneesIdx >= 0 ? cols[assigneesIdx] : cols[3]) || "—",
          plan: "Import từ CSV",
          deadline:
            (hasHeader && deadlineIdx >= 0 ? cols[deadlineIdx] : cols[4]) || "—",
          progress: Number.isFinite(numericProgress)
            ? Math.max(0, Math.min(100, Math.round(numericProgress)))
            : 0,
          note:
            (hasHeader && noteIdx >= 0 ? cols[noteIdx] : cols[6]) || "Import từ file",
        };
      })
      .filter(Boolean);
  }

  return [];
}

export default function TaskSectionTab({
  section,
  title,
  items,
  onChangeProgress,
  onAddTask,
  inventorySummary,
  driveConfig,
  selectedWeek,
  weekOptions,
  onChangeWeek,
}) {
  const [query, setQuery] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("ALL");
  const [newTitle, setNewTitle] = useState("");
  const [newOwner, setNewOwner] = useState("");
  const [newDeadline, setNewDeadline] = useState("02/01/2027");

  const [uploadType, setUploadType] = useState("all");
  const [downloadFormat, setDownloadFormat] = useState("csv");

  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState(null);

  const activeAccept = useMemo(
    () => UPLOAD_TYPE_OPTIONS.find((opt) => opt.value === uploadType)?.accept || "*/*",
    [uploadType]
  );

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
      id: `${section}-${selectedWeek}-${Date.now()}`,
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

    let importedCount = 0;
    try {
      const lower = picked.name.toLowerCase();
      if (lower.endsWith(".csv") || lower.endsWith(".json")) {
        const text = await picked.text();
        const imported = parseImportedTasks(
          text,
          picked.name,
          section,
          selectedWeek,
          items.length
        );
        imported.forEach((task) => onAddTask(section, task));
        importedCount = imported.length;
      }
    } catch (parseErr) {
      setUploadStatus({
        ok: false,
        message: `Không đọc được dữ liệu từ ${picked.name}: ${parseErr.message}`,
      });
      setUploading(false);
      return;
    }

    try {
      const folderId =
        driveConfig?.sectionFolders?.[section] || driveConfig?.folderId || "";
      const result = await uploadFileToDrive({
        file: picked,
        section,
        weekKey: selectedWeek,
        webhookUrl: driveConfig?.webhookUrl,
        folderId,
      });

      const importNote =
        importedCount > 0 ? ` · Đã nạp ${importedCount} đầu việc vào bảng` : "";
      setUploadStatus({
        ok: true,
        message: `Đã lưu ${picked.name} vào Drive (${title} · ${selectedWeek})${importNote}.`,
        url: result.url,
      });
    } catch (err) {
      const importNote =
        importedCount > 0
          ? `Đã nạp ${importedCount} đầu việc vào bảng (nhưng upload Drive lỗi: ${err.message})`
          : err.message;
      setUploadStatus({ ok: importedCount > 0, message: importNote });
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = () => {
    exportReport(downloadFormat, `huy-thinh-${section}-${selectedWeek}`, filtered, {
      section,
      title,
      weekKey: selectedWeek,
    });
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
            {uploading ? "Đang tải..." : "Upload file bộ phận"}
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
            onClick={handleDownload}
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
                <th className="w-48 px-4 py-3">Tiến độ</th>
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
