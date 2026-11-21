/**
 * vscode を import しない純粋なモジュール（argList / hoverCore など）から使う表示文字列の翻訳。
 * 拡張の起動時に setL10n(vscode.l10n) で本物につなぐ。Node だけのテストでは英語原文に {0} などを埋めて返す。
 */
type Arg = string | number | boolean;
type Translate = (message: string, ...args: Arg[]) => string;

/** {0} {1} … を args で置き換える（args が無ければそのまま。vscode.l10n.t と同じ） */
function plain(message: string, ...args: Arg[]): string {
  if (args.length === 0) { return message; }
  return message.replace(/\{(\d+)\}/g, (m, i) => (args[+i] !== undefined ? String(args[+i]) : m));
}

let impl: Translate = plain;

export const l10n = {
  t: (message: string, ...args: Arg[]): string => impl(message, ...args),
};

/** vscode.l10n を渡す（activate の最初に呼ぶ） */
export function setL10n(v: { t(message: string, ...args: Arg[]): string }): void {
  impl = (message, ...args) => v.t(message, ...args);
}
