let lastClick = { tab: "", path: "", pane: -1, at: -1000 };
export function resetClick(): void {
  lastClick.at = -1000;
}
export function repeatedClick(
  tab: string,
  pane: number,
  path: string,
  event: { ctrlKey: boolean; shiftKey: boolean; altKey: boolean }
): boolean {
  const now = Date.now();
  const plain = !event.ctrlKey && !event.shiftKey && !event.altKey;
  const repeat =
    plain &&
    lastClick.tab === tab &&
    lastClick.pane === pane &&
    lastClick.path === path &&
    now >= lastClick.at &&
    now - lastClick.at < 500;
  lastClick = { tab, path, pane, at: plain && !repeat ? now : -1000 };
  return repeat;
}
