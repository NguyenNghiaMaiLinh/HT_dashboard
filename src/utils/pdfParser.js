import * as pdfjsLib from "pdfjs-dist";

// Vite 5/6 ESM worker resolution
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

export async function extractPdfLines(file) {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;
  const lines = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    // Nhóm các token theo tọa độ Y gần nhau để giữ đúng hàng bảng
    const rowMap = new Map();
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const y = Math.round(item.transform[5] / 4) * 4;
      const x = item.transform[4];
      if (!rowMap.has(y)) rowMap.set(y, []);
      rowMap.get(y).push({ x, str: item.str.trim() });
    }

    const sortedYs = Array.from(rowMap.keys()).sort((a, b) => b - a);
    for (const y of sortedYs) {
      const rowText = rowMap
        .get(y)
        .sort((a, b) => a.x - b.x)
        .map((t) => t.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (rowText) {
        lines.push({ page: pageNum, text: rowText });
      }
    }
  }

  return lines;
}

export function suggestTasksFromPdfLines(lines, section, selectedWeek, baseCount) {
  const candidates = [];

  lines.forEach((entry, idx) => {
    const raw = entry.text;
    // Bỏ qua dòng tiêu đề/header ngắn hoặc phân trang phổ biến
    if (
      raw.length < 6 ||
      /^(stt|hạng mục|phụ trách|tiến độ|trang\s+\d+|cộng hòa xã hội)/i.test(raw)
    ) {
      return;
    }

    const pctMatch = raw.match(/(\d{1,3})\s*%/);
    const dateMatch = raw.match(/\b(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/);
    const codeMatch = raw.match(/^(\d{1,3})[.)\s-]+/);

    const progress = pctMatch
      ? Math.max(0, Math.min(100, Number(pctMatch[1])))
      : 0;

    const title = raw
      .replace(/^(\d{1,3})[.)\s-]+/, "")
      .replace(/\s*(\d{1,3})\s*%.*$/, "")
      .trim();

    if (!title) return;

    candidates.push({
      id: `${section}-${selectedWeek}-pdf-${Date.now()}-${idx}`,
      code: codeMatch ? codeMatch[1] : String(baseCount + candidates.length + 1),
      title: title.slice(0, 180),
      owner: "Chưa phân công",
      assignees: "—",
      plan: `Trích từ PDF (trang ${entry.page})`,
      deadline: dateMatch ? dateMatch[1] : "—",
      progress,
      note: raw,
      selected: Boolean(pctMatch || codeMatch),
    });
  });

  return candidates;
}
