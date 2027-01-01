type Word = { text: string; join?: boolean };
export type Update =
  | { type: "eou" }
  | { type: "partial"; open: Word[]; tail: Word[] }
  | { type: "commit" | "replace"; words: Word[] };
export function mergeWords(
  state: { fixed: Word[]; pending: Word[] },
  updates: Update[],
) {
  for (const u of updates) {
    if (u.type === "partial") state.pending = [...u.open, ...u.tail];
    else if (u.type === "commit" || u.type === "replace") {
      state.fixed =
        u.type === "replace" ? u.words : state.fixed.concat(u.words);
      state.pending = [];
    }
  }
  return state.fixed
    .concat(state.pending)
    .map((w) => (w.join ? "" : " ") + w.text)
    .join("")
    .trim();
}
