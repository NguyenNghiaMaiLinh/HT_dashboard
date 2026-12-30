const STATE_FILENAME = "huy-thinh-tasks-by-week.json";

function resolveRootFolder_(folderInput) {
  const raw = String(folderInput || "").trim();
  if (!raw) return DriveApp.getRootFolder();

  const match = raw.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  const candidateId = match ? match[1] : raw;

  try {
    return DriveApp.getFolderById(candidateId);
  } catch (e) {
    const byName = DriveApp.getFoldersByName(raw);
    if (byName.hasNext()) return byName.next();
    throw new Error("Invalid file or folder ID: " + raw);
  }
}

function getOrCreateFolder_(parentFolder, folderName) {
  const cleanName = String(folderName || "").trim();
  if (!cleanName) return parentFolder;

  const existing = parentFolder.getFoldersByName(cleanName);
  return existing.hasNext() ? existing.next() : parentFolder.createFolder(cleanName);
}

function getOrCreateStateFile_(rootFolder) {
  const files = rootFolder.getFilesByName(STATE_FILENAME);
  if (files.hasNext()) return files.next();
  return rootFolder.createFile(STATE_FILENAME, "{}", MimeType.PLAIN_TEXT);
}

function getVnIsoWeekKey_() {
  const now = new Date();
  const vnDate = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }));
  const target = new Date(vnDate.getFullYear(), vnDate.getMonth(), vnDate.getDate());
  const dayNum = target.getDay() || 7;
  target.setDate(target.getDate() + 4 - dayNum);
  const year = target.getFullYear();
  const yearStart = new Date(year, 0, 1);
  const week = Math.ceil(((target - yearStart) / 86400000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

function sanitizeWeekFolderName_(weekKey) {
  const raw = String(weekKey || "").trim();
  if (!raw) return getVnIsoWeekKey_();

  const match = /^(\d{4})-w(\d{1,2})$/i.exec(raw);
  if (match) {
    return `${match[1]}-W${String(match[2]).padStart(2, "0")}`;
  }
  return raw.toUpperCase();
}

function resolveDepartmentFolder_(rootFolder, section) {
  const sectionFolderMap = {
    overview: "Tong quan",
    warehouse: "Kho",
    production: "San xuat",
    construction: "Dau tu - Xay dung",
  };
  const subName = sectionFolderMap[section];
  return subName ? getOrCreateFolder_(rootFolder, subName) : rootFolder;
}

function outputJson_(payload, callback) {
  const jsonText = JSON.stringify(payload);
  if (callback) {
    return ContentService.createTextOutput(`${callback}(${jsonText});`).setMimeType(
      ContentService.MimeType.JAVASCRIPT
    );
  }
  return ContentService.createTextOutput(jsonText).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const callback = (e && e.parameter && e.parameter.callback) || "";
  try {
    const action = (e && e.parameter && e.parameter.action) || "load_tasks";
    const folderId = (e && e.parameter && e.parameter.folderId) || "";
    const requestedWeek = sanitizeWeekFolderName_(
      (e && e.parameter && e.parameter.weekKey) || getVnIsoWeekKey_()
    );
    const rootFolder = resolveRootFolder_(folderId);

    if (action === "load_tasks") {
      const file = getOrCreateStateFile_(rootFolder);
      const raw = file.getBlob().getDataAsString() || "{}";
      const tasksByWeek = JSON.parse(raw);

      if (!tasksByWeek[requestedWeek]) {
        tasksByWeek[requestedWeek] = {
          warehouse: [],
          production: [],
          construction: [],
        };
      }

      return outputJson_(
        {
          ok: true,
          currentWeek: requestedWeek,
          tasksByWeek,
          updatedAt: file.getLastUpdated().toISOString(),
          url: file.getUrl(),
        },
        callback
      );
    }

    return outputJson_({ ok: false, error: "Action không hợp lệ" }, callback);
  } catch (err) {
    return outputJson_({ ok: false, error: err.message }, callback);
  }
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents || "{}");
    const rootFolder = resolveRootFolder_(data.folderId);

    // 1) Nhánh lưu dữ liệu tiến độ theo tuần
    if (data.action === "save_tasks") {
      const file = getOrCreateStateFile_(rootFolder);
      file.setContent(JSON.stringify(data.tasksByWeek || {}, null, 2));
      return ContentService.createTextOutput(
        JSON.stringify({
          ok: true,
          id: file.getId(),
          url: file.getUrl(),
          updatedAt: new Date().toISOString(),
        })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    // 2) Nhánh tạo sẵn đủ 4 thư mục bộ phận + thư mục tuần hiện tại
    if (data.action === "ensure_week_folders") {
      const weekFolderName = sanitizeWeekFolderName_(data.weekKey);
      const sections = ["overview", "warehouse", "production", "construction"];
      const created = sections.map((sec) => {
        const deptFolder = resolveDepartmentFolder_(rootFolder, sec);
        const weekFolder = getOrCreateFolder_(deptFolder, weekFolderName);
        return `${deptFolder.getName()}/${weekFolder.getName()}`;
      });
      return ContentService.createTextOutput(
        JSON.stringify({
          ok: true,
          week: weekFolderName,
          folders: created,
        })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    // 3) Nhánh upload file báo cáo: Thư mục gốc -> Bộ phận -> Tuần
    const blob = Utilities.newBlob(
      Utilities.base64Decode(data.base64),
      data.mimeType || "application/octet-stream",
      data.name
    );

    const deptFolder = resolveDepartmentFolder_(rootFolder, data.section);
    const weekFolderName = sanitizeWeekFolderName_(data.weekKey);
    const targetFolder = getOrCreateFolder_(deptFolder, weekFolderName);

    const file = targetFolder.createFile(blob);
    return ContentService.createTextOutput(
      JSON.stringify({
        ok: true,
        id: file.getId(),
        url: file.getUrl(),
        folderPath: `${deptFolder.getName()}/${targetFolder.getName()}`,
      })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: err.message })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
