export const WEBHOOK_KEY = "huy_thinh_drive_webhook";
export const FOLDER_KEY = "huy_thinh_drive_folder";
export const SECTION_FOLDERS_KEY = "huy_thinh_drive_section_folders";

export function getSectionFolderMap() {
  try {
    const raw = localStorage.getItem(SECTION_FOLDERS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      overview: parsed.overview || "",
      warehouse: parsed.warehouse || "",
      production: parsed.production || "",
      construction: parsed.construction || "",
    };
  } catch {
    return { overview: "", warehouse: "", production: "", construction: "" };
  }
}

export async function uploadFileToDrive({ file, section, webhookUrl, folderId }) {
  const url = (webhookUrl || localStorage.getItem(WEBHOOK_KEY) || "").trim();
  if (!url) {
    throw new Error("Chưa cấu hình Google Apps Script Web App URL (mở nút Google Drive trên header).");
  }
  if (!file) {
    throw new Error("Vui lòng chọn file cần tải lên.");
  }

  const sectionMap = getSectionFolderMap();
  const targetFolderId = (
    folderId ||
    sectionMap[section] ||
    localStorage.getItem(FOLDER_KEY) ||
    ""
  ).trim();

  const base64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.split(",")[1] || "");
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const safeName = `${section}-tuan52-${file.name}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      name: safeName,
      section,
      mimeType: file.type || "application/octet-stream",
      base64,
      folderId: targetFolderId,
    }),
  });

  const json = await res.json();
  if (!json.ok) {
    throw new Error(json.error || "Upload lên Google Drive thất bại.");
  }
  return json;
}
