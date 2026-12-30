export function exportReport(format, baseName, rows, meta = {}) {
  const safeName = String(baseName || "bao-cao").replace(/[^\w.-]+/g, "_");
  const headers = ["STT", "Hạng mục", "Phụ trách", "Thực hiện", "Hạn", "Tiến độ (%)", "Ghi chú"];

  const escapeCsv = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const escapeHtml = (v) =>
    String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");

  let blob;
  let filename;

  if (format === "json") {
    blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), ...meta, items: rows }, null, 2)],
      { type: "application/json;charset=utf-8;" }
    );
    filename = `${safeName}.json`;
  } else if (format === "txt") {
    const lines = rows.map(
      (r, idx) =>
        `${idx + 1}. [${r.progress ?? 0}%] ${r.title || ""} | Phụ trách: ${r.owner || "—"} | Hạn: ${
          r.deadline || "—"
        } | Ghi chú: ${r.note || ""}`
    );
    blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/plain;charset=utf-8;" });
    filename = `${safeName}.txt`;
  } else if (format === "xls") {
    const trRows = rows
      .map(
        (r) =>
          `<tr>${[r.code, r.title, r.owner, r.assignees, r.deadline, r.progress, r.note]
            .map((v) => `<td>${escapeHtml(v)}</td>`)
            .join("")}</tr>`
      )
      .join("");
    const html = `<html><head><meta charset="UTF-8" /></head><body><table border="1"><thead><tr>${headers
      .map((h) => `<th>${escapeHtml(h)}</th>`)
      .join("")}</tr></thead><tbody>${trRows}</tbody></table></body></html>`;
    blob = new Blob(["\uFEFF" + html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    filename = `${safeName}.xls`;
  } else {
    const lines = rows.map((r) =>
      [r.code, r.title, r.owner, r.assignees, r.deadline, r.progress, r.note]
        .map(escapeCsv)
        .join(",")
    );
    blob = new Blob(["\uFEFF" + [headers.join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    filename = `${safeName}.csv`;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportCsv(filename, rows) {
  const base = String(filename || "export.csv").replace(/\.csv$/i, "");
  exportReport("csv", base, rows);
}
