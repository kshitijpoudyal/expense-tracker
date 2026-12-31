/** Room kept under the field you type in, enough for most of the button that often follows it. */
const BELOW = 72;
const ABOVE = 16;

/**
 * How far a scroll view has to be scrolled for a field to be in view, or null when it already is.
 * `top` and `height` place the field in the content; `scroll`, `view` and `content` describe the scroll view.
 */
export function revealOffset({ top, height, scroll, view, content }: { top: number; height: number; scroll: number; view: number; content: number }): number | null {
  const end = Math.max(content - view, 0);
  const lowest = Math.max(top - ABOVE, 0);
  let next = scroll;
  if (top + height + BELOW > scroll + view) next = top + height + BELOW - view;
  // The start of the field wins when both ends don't fit.
  next = Math.min(next, lowest, end);
  return Math.abs(next - scroll) < 1 ? null : next;
}
