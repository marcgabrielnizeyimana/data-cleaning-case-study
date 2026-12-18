const fs = require("fs"), path = require("path");
const D = require("docx");
const { Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle, AlignmentType, ImageRun,
  Footer, PageNumber, NumberFormat, LevelFormat, HeadingLevel, TabStopType, LeaderType, VerticalAlign, PageBreak } = D;

const NAVY = "1F3A5F", GREY = "555555", LINE = "D5DCE6", BOXBG = "EAF1F8", HEAD2 = "2E74B5";
const FONT = "Arial", W = 9524;
const ROOT = path.resolve(__dirname, "..");

// ---------- inline text with **bold** and _italic_ markers
function runs(text, o = {}) {
  const out = []; const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
  for (const p of parts) {
    if (!p) continue;
    const b = p.startsWith("**") && p.endsWith("**");
    out.push(new TextRun({ text: b ? p.slice(2, -2) : p, bold: b || o.bold, italics: o.italics, color: o.color, size: o.size || 20, font: FONT, characterSpacing: o.cs }));
  }
  return out;
}
const body = (t, o = {}) => new Paragraph({ children: runs(t, o), alignment: o.align || AlignmentType.JUSTIFIED, spacing: { after: o.after ?? 120, before: o.before ?? 0, line: 276 }, keepNext: o.keepNext, keepLines: o.keepLines });
const bullet = (t, lvl = 0) => new Paragraph({ children: runs(t), numbering: { reference: "bul", level: lvl }, alignment: AlignmentType.JUSTIFIED, spacing: { after: 80, line: 264 } });
const h1 = (t, id) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: t, font: FONT })], keepNext: true, pageBreakBefore: false });
const h2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: t, font: FONT })] });
const h3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun({ text: t, font: FONT })] });
const frontTitle = (t, pb = true) => new Paragraph({ pageBreakBefore: pb, keepNext: true, border: { bottom: { style: BorderStyle.SINGLE, size: 8, space: 6, color: NAVY } }, spacing: { after: 240 }, children: [new TextRun({ text: t, font: FONT, bold: true, color: NAVY, size: 32 })] });
const spacer = (n = 120) => new Paragraph({ spacing: { after: n }, children: [] });

// ---------- registry for numbering captions (two-pass)
const REG = { table: [], figure: [] };
let CNT = { table: 0, figure: 0 };
function resetCounters() { CNT = { table: 0, figure: 0 }; }
function caption(kind, title) {
  const n = ++CNT[kind]; const label = (kind === "table" ? "Table " : "Figure ") + n;
  REG[kind][n - 1] = { n, label, title };
  return new Paragraph({ keepNext: true, spacing: { before: 160, after: 60 }, alignment: AlignmentType.JUSTIFIED,
    children: [new TextRun({ text: label + ". " + title, italics: true, color: GREY, size: 20, font: FONT })] });
}
const note = (t) => new Paragraph({ spacing: { before: 40, after: 160 }, alignment: AlignmentType.JUSTIFIED, children: [new TextRun({ text: t, italics: true, color: GREY, size: 17, font: FONT })] });

// ---------- tables
const cellBorder = { top: { style: BorderStyle.SINGLE, size: 4, color: LINE }, bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE }, left: { style: BorderStyle.SINGLE, size: 4, color: LINE }, right: { style: BorderStyle.SINGLE, size: 4, color: LINE } };
function cell(text, w, o = {}) {
  const paras = String(text).split("\n").map(t => new Paragraph({ spacing: { after: 0, line: 240 }, alignment: o.align || AlignmentType.LEFT, children: runs(t, { size: o.size || 17, bold: o.bold, color: o.color }) }));
  return new TableCell({ width: { size: w, type: WidthType.DXA }, borders: cellBorder, verticalAlign: VerticalAlign.CENTER,
    shading: o.fill ? { type: ShadingType.CLEAR, fill: o.fill, color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 90, right: 90 }, children: paras });
}
const FILL = { green: "D9EAD3", amber: "FFF2CC", orange: "FCE5CD", red: "F4CCCC", band: "F3F6FA" };
// rows: array of arrays; a cell may be a string or {t, fill, bold, align}
function table(headers, rows, widths, o = {}) {
  const sum = widths.reduce((a, b) => a + b, 0); if (sum !== W && !o.keepWidth) { const k = W / sum; widths = widths.map(x => Math.round(x * k)); widths[widths.length - 1] += W - widths.reduce((a, b) => a + b, 0); }
  const head = new TableRow({ tableHeader: true, cantSplit: true, children: headers.map((h, i) => cell(h, widths[i], { fill: NAVY, bold: true, color: "FFFFFF", align: (o.numCols || []).includes(i) ? AlignmentType.RIGHT : AlignmentType.LEFT })) });
  const trs = rows.map((r, ri) => new TableRow({ cantSplit: true, children: r.map((c, i) => {
    const v = typeof c === "object" && c !== null ? c : { t: c };
    return cell(v.t, widths[i], { fill: v.fill || (o.band && ri % 2 ? FILL.band : undefined), bold: v.bold || (o.boldFirst && i === 0), align: v.align || ((o.numCols || []).includes(i) ? AlignmentType.RIGHT : AlignmentType.LEFT) });
  }) }));
  return new Table({ width: { size: widths.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: widths, rows: [head, ...trs] });
}
// key/value sheet (technical sheet look)
function sheet(rows) {
  const w = [2500, 7024];
  const b = { style: BorderStyle.SINGLE, size: 4, color: LINE }, none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: w, rows: rows.map(([k, v]) => new TableRow({ cantSplit: true, children: [
    new TableCell({ width: { size: w[0], type: WidthType.DXA }, borders: { top: none, left: none, right: none, bottom: b }, shading: { type: ShadingType.CLEAR, fill: "F3F6FA", color: "auto" }, margins: { top: 80, bottom: 80, left: 100, right: 100 },
      children: [new Paragraph({ spacing: { after: 0 }, children: [new TextRun({ text: k, bold: true, color: NAVY, size: 20, font: FONT })] })] }),
    new TableCell({ width: { size: w[1], type: WidthType.DXA }, borders: { top: none, left: none, right: none, bottom: b }, margins: { top: 80, bottom: 80, left: 100, right: 100 },
      children: [new Paragraph({ spacing: { after: 0, line: 252 }, children: runs(v, { size: 20 }) })] })] })) });
}
// key findings box
function keyBox(title, items) {
  const bd = { style: BorderStyle.SINGLE, size: 6, color: "BFC8D6" };
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [W], rows: [new TableRow({ cantSplit: true, children: [new TableCell({
    width: { size: W, type: WidthType.DXA }, borders: { top: bd, bottom: bd, left: bd, right: bd }, shading: { type: ShadingType.CLEAR, fill: BOXBG, color: "auto" }, margins: { top: 100, bottom: 80, left: 160, right: 160 },
    children: [new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: title, bold: true, color: NAVY, size: 20, font: FONT })] }),
      ...items.map(t => new Paragraph({ numbering: { reference: "bul", level: 0 }, alignment: AlignmentType.JUSTIFIED, spacing: { after: 60, line: 252 }, children: runs(t, { size: 19 }) }))] })] })] });
}
// ---------- images
function pngSize(f) { const d = fs.readFileSync(f); return [d.readUInt32BE(16), d.readUInt32BE(20)]; }
function figure(file, title, srcNote, wpx = 600) {
  const f = path.join(ROOT, "charts", file); const [w, h] = pngSize(f);
  return [caption("figure", title),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, keepNext: true, children: [new ImageRun({ type: "png", data: fs.readFileSync(f), transformation: { width: wpx, height: Math.round(wpx * h / w) },
      altText: { title, description: title, name: file } })] }),
    note(srcNote || "Source: synthetic orders data (seeded generator); SQL pipeline in sql/02_clean_pipeline.sql.")];
}
// ---------- footers
const footer = (cap) => new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
  new TextRun({ text: cap + "  |  Page ", size: 16, color: GREY, font: FONT }), new TextRun({ children: [PageNumber.CURRENT], size: 16, color: GREY, font: FONT })] })] });

module.exports = { D, fs, path, ROOT, NAVY, GREY, LINE, BOXBG, HEAD2, FONT, W, FILL, runs, body, bullet, h1, h2, h3, frontTitle, spacer, caption, note, table, sheet, keyBox, figure, footer, REG, resetCounters, cell };
