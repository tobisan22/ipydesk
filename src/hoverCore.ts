/**
 * 停止中のホバー（エディタで変数名にカーソルを合わせると中身を出す）の、vscode に依らない部分。
 *  - exprAt: カーソル位置の名前（a または a.b.c）を取り出す
 *  - hoverMarkdown: Python の答え（op hover）を Markdown にする
 */
import { l10n } from "./l10nCore";

/** Python の op hover の答え（varview.hover） */
export interface HoverData {
  value?: string;
  size?: string;
  cls?: string;
  note?: string;                 // 評価しなかった理由（property など）
  text?: string;                 // 文字列の中身
  textMore?: number;
  open?: boolean;                // Variable Editor で開ける
  kind?: string;
  rows?: number;
  cols?: number;
  pages?: number[];
  block?: {
    r1: number; c1: number;
    cells: string[][];
    rowLabels?: string[];
    colLabels?: string[];
  };
  kids?: { name: string; value: string; size: string; cls: string }[];
  more?: number;
}

const KEYWORDS = new Set([
  "False", "None", "True", "and", "as", "assert", "async", "await", "break", "class", "continue",
  "def", "del", "elif", "else", "except", "finally", "for", "from", "global", "if", "import", "in",
  "is", "lambda", "nonlocal", "not", "or", "pass", "raise", "return", "try", "while", "with", "yield",
]);

const isWord = (ch: string | undefined) => !!ch && /[\p{L}\p{N}_]/u.test(ch);
const isIdent = (s: string) => /^[\p{L}_][\p{L}\p{N}_]*$/u.test(s);

/** line の col より前が、文字列かコメントの中なら true（1 行の中だけで判定する） */
function inStringOrComment(line: string, col: number): boolean {
  let quote = "";
  for (let i = 0; i < col && i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === "\\") { i++; continue; }
      if (line.startsWith(quote, i)) { i += quote.length - 1; quote = ""; }
    } else if (ch === "#") {
      return true;
    } else if (ch === "'" || ch === '"') {
      quote = line.startsWith(ch.repeat(3), i) ? ch.repeat(3) : ch;
      i += quote.length - 1;
    }
  }
  return quote !== "";
}

/**
 * カーソル位置の名前を返す。`sim.state.pos` の `state` の上なら `sim.state`
 * （カーソルのある語まで。その右は含めない）。
 * 文字列・コメントの中、予約語、数値、`f(x).y` や `a[0].b` のように
 * 左側が名前だけでできていないものは undefined（式は評価しない）。
 */
export function exprAt(line: string, col: number): { expr: string; start: number; end: number } | undefined {
  if (col > line.length) { return undefined; }
  let a = col, b = col;
  while (a > 0 && isWord(line[a - 1])) { a--; }
  while (b < line.length && isWord(line[b])) { b++; }
  if (a === b || !isIdent(line.slice(a, b))) { return undefined; }
  if (inStringOrComment(line, a)) { return undefined; }
  let start = a;
  while (start > 0 && line[start - 1] === ".") {
    let k = start - 1;
    while (k > 0 && isWord(line[k - 1])) { k--; }
    if (k === start - 1) { return undefined; }           // `).x` `].x` や先頭のドット
    if (!isIdent(line.slice(k, start - 1))) { return undefined; }   // `1.real` など
    start = k;
  }
  const parts = line.slice(start, b).split(".");
  if (parts.some(p => KEYWORDS.has(p))) { return undefined; }
  return { expr: parts.join("."), start, end: b };
}

/** Markdown の記号を無効にする（セルの値・変数名をそのまま出す） */
export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/[\\`*_{}[\]<>|~#$]/g, "\\$&").replace(/\r?\n/g, " ");
}

/** 文字列の中身をコードブロックで出す（``` を含んでも壊れないように囲みを伸ばす） */
function fence(text: string): string {
  let f = "```";
  while (text.includes(f)) { f += "`"; }
  return `${f}text\n${text}\n${f}`;
}

/**
 * ホバーの Markdown。openCmd は「Variable Editor で開く」のリンク先（command: URI）
 */
export function hoverMarkdown(expr: string, h: HoverData, scope: string | undefined, openCmd?: string): string {
  const head = [`**${esc(expr)}**`];
  if (h.cls) { head.push(esc(h.cls)); }
  if (h.size) { head.push(esc(h.size)); }
  const out: string[] = [head.join("  ·  ")];

  if (h.note) {
    out.push(`_${esc(h.note)}_`);
  } else if (h.text !== undefined) {
    out.push(fence(h.text + (h.textMore ? "\n" + l10n.t("… {0} more characters", h.textMore) : "")));
  } else if (h.block && h.open) {
    const b = h.block;
    const rows = h.rows ?? b.r1, cols = h.cols ?? b.c1;
    if (h.value && h.kind === "ndarray") { out.push(esc(h.value)); }
    if (b.cells.length && b.c1 > 0) {
      const moreC = cols > b.c1;
      const colNames = b.colLabels ?? Array.from({ length: b.c1 }, (_, c) => String(c));
      const header = ["", ...colNames.map(esc), ...(moreC ? ["…"] : [])];
      const lines = [
        `| ${header.join(" | ")} |`,
        `|${header.map(() => "--:").join("|")}|`,
        ...b.cells.map((r, i) =>
          `| **${esc(b.rowLabels?.[i] ?? String(i))}** | ${[...r.map(esc), ...(moreC ? ["…"] : [])].join(" | ")} |`),
      ];
      if (rows > b.r1) {
        lines.push(`| … | ${header.slice(1).map(() => "…").join(" | ")} |`);
      }
      out.push(lines.join("\n"));
      const notes: string[] = [];
      if (rows > b.r1 || moreC) { notes.push(l10n.t("Top-left {0}×{1} of {2}×{3}", b.r1, b.c1, rows, cols)); }
      if (h.pages?.length) { notes.push(l10n.t("First page of dimensions 3 and up ([:, :, {0}])", h.pages.map(() => "0").join(", "))); }
      if (notes.length) { out.push("_" + (notes.length > 1 ? l10n.t("{0}, {1}", notes[0], notes[1]) : notes[0]) + "_"); }
    } else if (h.value) {
      out.push(esc(h.value));
    }
  } else if (h.kids?.length) {
    const lines = [`| ${l10n.t("Name")} | ${l10n.t("Value")} | ${l10n.t("Size")} | ${l10n.t("Class")} |`, "|:--|:--|:--|:--|",
      ...h.kids.map(k => `| ${esc(k.name)} | ${esc(k.value)} | ${esc(k.size)} | ${esc(k.cls)} |`)];
    out.push(lines.join("\n"));
    if (h.more) { out.push("_" + l10n.t("… {0} more", h.more) + "_"); }
  } else if (h.value !== undefined) {
    out.push(fence(h.value));
  }

  const foot: string[] = [];
  if (h.open && openCmd) { foot.push("[" + l10n.t("$(table) Open in Variable Editor") + "](" + openCmd + ")"); }
  if (scope) { foot.push(esc(scope)); }
  if (foot.length) { out.push(foot.join("  ·  ")); }
  return out.join("\n\n");
}
