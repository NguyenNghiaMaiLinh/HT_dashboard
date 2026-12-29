export function exportCsv(filename, rows) {
  const headers = ["STT", "Hạng mục", "Phụ trách", "Thực hiện", "Hạn", "Tiến độ (%)", "Ghi chú"];
  const lines = rows.map((r) =>
    [r.code, r.title, r.owner, r.assignees, r.deadline, r.progress, r.note]
      .map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`)
      .join(",")
  );
  const blob = new Blob(["\uFEFF" + [headers.join(","), ...lines].join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
