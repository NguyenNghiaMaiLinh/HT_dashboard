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

export async function uploadFileToDrive({
  file,
  section,
  weekKey = "tuan52",
  webhookUrl,
  folderId,
}) {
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

  const safeWeek = String(weekKey || "tuan52").toLowerCase();
  const safeName = `${section}-${safeWeek}-${file.name}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      name: safeName,
      section,
      weekKey: safeWeek,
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

export async function saveTasksToDrive({ tasksByWeek, webhookUrl, folderId }) {
  const url = (webhookUrl || localStorage.getItem(WEBHOOK_KEY) || "").trim();
  if (!url) {
    throw new Error("Chưa cấu hình Google Apps Script Web App URL.");
  }

  const targetFolderId = (folderId || localStorage.getItem(FOLDER_KEY) || "").trim();
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      action: "save_tasks",
      folderId: targetFolderId,
      tasksByWeek,
    }),
  });

  const json = await res.json();
  if (!json.ok) {
    throw new Error(json.error || "Lưu dữ liệu tiến độ lên Drive thất bại.");
  }
  return json;
}

export function loadTasksFromDrive({ webhookUrl, folderId, weekKey }) {
  const url = (webhookUrl || localStorage.getItem(WEBHOOK_KEY) || "").trim();
  if (!url) {
    return Promise.reject(new Error("Chưa cấu hình Google Apps Script Web App URL."));
  }

  const targetFolderId = (folderId || localStorage.getItem(FOLDER_KEY) || "").trim();

  return new Promise((resolve, reject) => {
    const cbName = `__huyThinhDriveCb_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const script = document.createElement("script");
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("Hết thời gian chờ phản hồi từ Google Apps Script (JSONP)."));
    }, 15000);

    function cleanup() {
      clearTimeout(timer);
      delete window[cbName];
      script.remove();
    }

    window[cbName] = (json) => {
      cleanup();
      if (!json || !json.ok) {
        reject(new Error(json?.error || "Tải dữ liệu tiến độ từ Drive thất bại."));
      } else {
        resolve(json);
      }
    };

    const params = new URLSearchParams({
      action: "load_tasks",
      folderId: targetFolderId,
      weekKey: weekKey || "",
      callback: cbName,
    });

    script.src = `${url}?${params.toString()}`;
    script.async = true;
    script.onerror = () => {
      cleanup();
      reject(new Error("Không tải được script từ Google Apps Script. Kiểm tra quyền Deploy (Anyone)."));
    };
    document.body.appendChild(script);
  });
}
