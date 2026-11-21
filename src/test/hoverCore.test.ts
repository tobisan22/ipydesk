import { test } from "node:test";
import * as assert from "node:assert/strict";
import { exprAt, hoverMarkdown, esc } from "../hoverCore";

const at = (line: string, word: string, nth = 0) => {
  let i = -1;
  for (let k = 0; k <= nth; k++) { i = line.indexOf(word, i + 1); }
  return exprAt(line, i + 1)?.expr;
};

test("exprAt: 名前とドットでつないだ名前", () => {
  assert.equal(at("y = alpha * 2", "alpha"), "alpha");
  assert.equal(at("y = sim.state.pos[0]", "sim"), "sim");
  assert.equal(at("y = sim.state.pos[0]", "state"), "sim.state");
  assert.equal(at("y = sim.state.pos[0]", "pos"), "sim.state.pos");
  assert.equal(at("角度 = np.deg2rad(θ)", "θ"), "θ");
  assert.deepEqual(exprAt("x = a.b", 4), { expr: "a", start: 4, end: 5 });   // 語の先頭
  assert.deepEqual(exprAt("x = a.b", 5), { expr: "a", start: 4, end: 5 });   // 語の末尾
});

test("exprAt: 評価しないもの", () => {
  assert.equal(at("y = f(x).shape", "shape"), undefined);
  assert.equal(at("y = a[0].real", "real"), undefined);
  assert.equal(at("for i in range(3):", "for"), undefined);
  assert.equal(at("for i in range(3):", "in"), undefined);
  assert.equal(at("x = 1e5", "1e5"), undefined);
  assert.equal(at("x = 12", "12"), undefined);
  assert.equal(at("print('alpha', alpha)", "alpha"), undefined);          // 文字列の中
  assert.equal(at("print('alpha', alpha)", "alpha", 1), "alpha");
  assert.equal(at("x = 1  # alpha を足す", "alpha"), undefined);          // コメント
  assert.equal(at("s = '#'; alpha = 1", "alpha"), "alpha");               // 文字列の中の #
  assert.equal(at('s = "it\'s"; alpha = 1', "alpha"), "alpha");
  assert.equal(at('s = """a"""; alpha = 1', "alpha"), "alpha");
  assert.equal(exprAt("x = 1 + 2", 6), undefined);                        // 記号の上
  assert.equal(exprAt("", 0), undefined);
});

test("hoverMarkdown: 表・構造体・文字列", () => {
  const md = hoverMarkdown("a", {
    value: "min 0 … max 59", size: "20×3", cls: "ndarray float64", open: true, kind: "ndarray",
    rows: 20, cols: 3, pages: [],
    block: { r1: 2, c1: 3, cells: [["0", "1", "2"], ["3", "4", "5"]] },
  }, "main（ローカル）", "command:x");
  assert.match(md, /\*\*a\*\*/);
  assert.match(md, /\| \*\*1\*\* \| 3 \| 4 \| 5 \|/);
  assert.match(md, /Top-left 2×3 of 20×3/);
  assert.match(md, /\]\(command:x\)/);

  const df = hoverMarkdown("df", {
    cls: "DataFrame", size: "2×1", open: true, kind: "dataframe", rows: 2, cols: 1,
    block: { r1: 2, c1: 1, cells: [["a|b"], ["*x*"]], rowLabels: ["r0", "r1"], colLabels: ["c_1"] },
  }, undefined, undefined);
  assert.match(df, /c\\_1/);
  assert.match(df, /a\\\|b/);
  assert.doesNotMatch(df, /Top-left/);
  assert.doesNotMatch(df, /Variable Editor/);

  const kids = hoverMarkdown("p", { cls: "P", kids: [{ name: "mass", value: "1.5", size: "", cls: "float" }], more: 3 }, undefined);
  assert.match(kids, /\| mass \| 1.5 \|/);
  assert.match(kids, /… 3 more/);

  assert.match(hoverMarkdown("s", { cls: "str", text: "a```b" }, undefined), /````text\na```b\n````/);
  assert.match(hoverMarkdown("c.h", { note: "プロパティのため、評価していません" }, undefined), /_プロパティ/);
  assert.equal(esc("<b>&"), "\\<b\\>&amp;");
});
