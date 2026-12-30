const VN_TIME_ZONE = "Asia/Ho_Chi_Minh";

function getVnNowParts() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: VN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
  };
}

// Trả về Thứ Hai của tuần ISO (year, week) theo UTC để tránh lệch múi giờ/DST
export function getIsoWeekMondayUtc(year, week) {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7; // Mon=1 .. Sun=7
  const week1Monday = new Date(Date.UTC(year, 0, 4 - (jan4Day - 1)));
  return new Date(week1Monday.getTime() + (week - 1) * 7 * 86400000);
}

// Tổng số tuần ISO của năm (52 hoặc 53)
export function getIsoWeeksInYear(year) {
  const dec28 = new Date(Date.UTC(year, 11, 28));
  const day = dec28.getUTCDay() || 7;
  const thursday = new Date(dec28.getTime() + (4 - day) * 86400000);
  const firstThursday = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4));
  const firstDay = firstThursday.getUTCDay() || 7;
  const week1Thursday = new Date(firstThursday.getTime() + (4 - firstDay) * 86400000);
  return 1 + Math.round((thursday - week1Thursday) / (7 * 86400000));
}

export function getIsoWeekInfo(dateInput = null) {
  let year;
  let month;
  let day;

  if (dateInput instanceof Date) {
    year = dateInput.getFullYear();
    month = dateInput.getMonth() + 1;
    day = dateInput.getDate();
  } else {
    const vn = getVnNowParts();
    year = vn.year;
    month = vn.month;
    day = vn.day;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const dayNum = utcDate.getUTCDay() || 7;
  const thursday = new Date(utcDate.getTime() + (4 - dayNum) * 86400000);
  const isoYear = thursday.getUTCFullYear();
  const week1Monday = getIsoWeekMondayUtc(isoYear, 1);
  const monday = new Date(thursday.getTime() - 3 * 86400000);
  const week = Math.floor((monday - week1Monday) / (7 * 86400000)) + 1;
  const sunday = new Date(monday.getTime() + 6 * 86400000);

  return {
    year: isoYear,
    week,
    key: `${isoYear}-W${String(week).padStart(2, "0")}`,
    monday,
    sunday,
  };
}

function formatShortDate(utcDate) {
  const dd = String(utcDate.getUTCDate()).padStart(2, "0");
  const mm = String(utcDate.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}`;
}

export function formatIsoWeekLabel(year, week) {
  const monday = getIsoWeekMondayUtc(year, week);
  const sunday = new Date(monday.getTime() + 6 * 86400000);
  const yyyy = sunday.getUTCFullYear();
  return `Tuần ${week} (${formatShortDate(monday)} – ${formatShortDate(sunday)}/${yyyy})`;
}

export function parseWeekKey(weekKey) {
  const match = /^(\d{4})-W(\d{1,2})$/i.exec(String(weekKey || "").trim());
  if (!match) return null;
  return { year: Number(match[1]), week: Number(match[2]) };
}

/**
 * Trả về toàn bộ các tuần ISO của `targetYear` (mặc định là năm ISO hiện tại).
 * Nếu `tasksByWeek` có key thuộc năm khác hoặc định dạng khác thì vẫn giữ kèm ở cuối.
 */
export function buildWeekOptions(tasksByWeek = {}, targetYear = null) {
  const currentInfo = getIsoWeekInfo();
  const year = Number(targetYear) || currentInfo.year;
  const totalWeeks = getIsoWeeksInYear(year);

  const options = [];
  const seen = new Set();

  for (let w = 1; w <= totalWeeks; w += 1) {
    const key = `${year}-W${String(w).padStart(2, "0")}`;
    const suffix = key === currentInfo.key ? " · Hiện tại" : "";
    options.push({
      key,
      year,
      week: w,
      label: `${formatIsoWeekLabel(year, w)}${suffix}`,
    });
    seen.add(key);
  }

  // Giữ thêm các tuần đã lưu trong dữ liệu nếu nằm ngoài năm đang chọn
  const extraKeys = Object.keys(tasksByWeek || {})
    .filter((k) => !seen.has(k))
    .sort();

  for (const key of extraKeys) {
    const parsed = parseWeekKey(key);
    options.push({
      key,
      year: parsed?.year || year,
      week: parsed?.week || 0,
      label: parsed ? `${formatIsoWeekLabel(parsed.year, parsed.week)} (${key})` : key,
    });
  }

  return options;
}
