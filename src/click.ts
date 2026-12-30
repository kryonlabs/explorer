import { listClick } from "./list-input.c";
let lastClick: ReturnType<typeof listClick>["next"] = null;
export function resetClick(): void {
  lastClick = null;
}
export function repeatedClick(
  tab: string,
  pane: number,
  path: string,
  event: { ctrlKey: boolean; shiftKey: boolean; altKey: boolean }
): boolean {
  const result = listClick(lastClick, { tab, pane, path }, event, Date.now());
  lastClick = result.next;
  return result.repeat;
}
