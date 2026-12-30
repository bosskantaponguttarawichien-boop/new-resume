import { fromRuns, toRuns, type RichText } from "./resume";

export const plainText = (value: RichText) =>
  toRuns(value)
    .map((r) => r.text)
    .join("");

/** Preserve untouched links and bold text when a form edits part of a rich text line. */
export function replaceText(value: RichText, next: string): RichText {
  if (typeof value === "string") return next;
  const old = plainText(value);
  if (old === next) return value;
  let left = 0;
  while (left < Math.min(old.length, next.length) && old[left] === next[left]) left++;
  let right = 0;
  while (right < Math.min(old.length, next.length) - left && old.at(-1 - right) === next.at(-1 - right))
    right++;
  function slice(start: number, end: number) {
    let offset = 0;
    return toRuns(value).flatMap((run) => {
      const text = run.text.slice(Math.max(0, start - offset), Math.max(0, end - offset));
      offset += run.text.length;
      return text ? [{ ...run, text }] : [];
    });
  }
  const inserted = next.slice(left, next.length - right);
  return fromRuns([
    ...slice(0, left),
    ...(inserted ? [{ text: inserted }] : []),
    ...slice(old.length - right, old.length),
  ]);
}
