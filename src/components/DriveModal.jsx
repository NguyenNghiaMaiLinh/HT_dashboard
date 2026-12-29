import { useEffect, useState } from "react";
import { CloudUpload, X, CheckCircle2, AlertCircle } from "lucide-react";
import {
  WEBHOOK_KEY,
  FOLDER_KEY,
  SECTION_FOLDERS_KEY,
  getSectionFolderMap,
} from "../utils/uploadToDrive";

const APPS_SCRIPT_CODE = `function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const blob = Utilities.newBlob(
      Utilities.base64Decode(data.base64),
      data.mimeType || "application/octet-stream",
      data.name
    );
    const rootFolder = data.folderId
      ? DriveApp.getFolderById(data.folderId)
      : DriveApp.getRootFolder();

    const sectionFolderMap = {
      overview: "Tong quan",
      warehouse: "Kho",
      production: "San xuat",
      construction: "Dau tu - Xay dung",
    };

    const subName = sectionFolderMap[data.section];
    let targetFolder = rootFolder;
    if (subName) {
      const existing = rootFolder.getFoldersByName(subName);
      targetFolder = existing.hasNext() ? existing.next() : rootFolder.createFolder(subName);
    }

    const file = targetFolder.createFile(blob);
    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, id: file.getId(), url: file.getUrl() })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: err.message })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}`;

export default function DriveModal({ onClose, onSaved }) {
  const [webhookUrl, setWebhookUrl] = useState(() => localStorage.getItem(WEBHOOK_KEY) || "");
  const [folderId, setFolderId] = useState(() => localStorage.getItem(FOLDER_KEY) || "");
  const [sectionFolders, setSectionFolders] = useState(() => getSectionFolderMap());
  const [file, setFile] = useState(null);
  const [section, setSection] = useState("warehouse");
  const [status, setStatus] = useState(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    localStorage.setItem(WEBHOOK_KEY, webhookUrl);
  }, [webhookUrl]);

  useEffect(() => {
    localStorage.setItem(FOLDER_KEY, folderId);
  }, [folderId]);

  useEffect(() => {
    localStorage.setItem(SECTION_FOLDERS_KEY, JSON.stringify(sectionFolders));
  }, [sectionFolders]);

  const handleSaveConfig = () => {
    localStorage.setItem(WEBHOOK_KEY, webhookUrl.trim());
    localStorage.setItem(FOLDER_KEY, folderId.trim());
    localStorage.setItem(SECTION_FOLDERS_KEY, JSON.stringify(sectionFolders));
    onSaved?.({ webhookUrl: webhookUrl.trim(), folderId: folderId.trim(), sectionFolders });
    setStatus({ ok: true, message: "Đã lưu cấu hình Google Drive." });
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!webhookUrl.trim()) {
      setStatus({ ok: false, message: "Vui lòng nhập Google Apps Script Web App URL." });
      return;
    }
    if (!file) {
      setStatus({ ok: false, message: "Vui lòng chọn file cần tải lên Drive." });
      return;
    }

    setUploading(true);
    setStatus(null);

    try {
      const targetFolderId = (sectionFolders[section] || folderId || "").trim();
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || "");
          resolve(result.split(",")[1] || "");
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const res = await fetch(webhookUrl.trim(), {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          name: `${section}-tuan52-${file.name}`,
          section,
          mimeType: file.type || "application/octet-stream",
          base64,
          folderId: targetFolderId,
        }),
      });

      const json = await res.json();
      if (json.ok) {
        setStatus({ ok: true, message: `Đã tải lên Drive: ${file.name}`, url: json.url });
      } else {
        setStatus({ ok: false, message: json.error || "Upload thất bại." });
      }
    } catch (err) {
      setStatus({
        ok: false,
        message: `Lỗi kết nối: ${err.message}. Kiểm tra quyền Deploy Web App (Anyone).`,
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2">
            <CloudUpload className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-semibold text-slate-900">Cấu hình & Lưu file Google Drive</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleUpload} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Google Apps Script Web App URL
            </label>
            <input
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Folder ID gốc (mặc định)
              </label>
              <input
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                placeholder="ID thư mục Huy Thịnh"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Folder ID - Kho
              </label>
              <input
                value={sectionFolders.warehouse}
                onChange={(e) =>
                  setSectionFolders((prev) => ({ ...prev, warehouse: e.target.value }))
                }
                placeholder="Tùy chọn"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Folder ID - Sản xuất
              </label>
              <input
                value={sectionFolders.production}
                onChange={(e) =>
                  setSectionFolders((prev) => ({ ...prev, production: e.target.value }))
                }
                placeholder="Tùy chọn"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Folder ID - Đầu tư & Xây dựng
              </label>
              <input
                value={sectionFolders.construction}
                onChange={(e) =>
                  setSectionFolders((prev) => ({ ...prev, construction: e.target.value }))
                }
                placeholder="Tùy chọn"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Bộ phận</label>
              <select
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="overview">Tổng quan</option>
                <option value="warehouse">Bộ phận Kho</option>
                <option value="production">Sản xuất – Nhà máy</option>
                <option value="construction">Đầu tư – Xây dựng</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Chọn file</label>
              <input
                type="file"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="mt-1 block w-full text-sm text-slate-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleSaveConfig}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Lưu cấu hình
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {uploading ? "Đang tải lên..." : "Tải lên Google Drive"}
            </button>
          </div>
        </form>

        {status && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-lg p-3 text-sm ${
              status.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"
            }`}
          >
            {status.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            <span>{status.message}</span>
            {status.url && (
              <a
                href={status.url}
                target="_blank"
                rel="noreferrer"
                className="ml-auto font-medium underline"
              >
                Mở file
              </a>
            )}
          </div>
        )}

        <div className="mt-6">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Mã Google Apps Script (tự tạo thư mục con theo bộ phận)
          </p>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
            {APPS_SCRIPT_CODE}
          </pre>
        </div>
      </div>
    </div>
  );
}
