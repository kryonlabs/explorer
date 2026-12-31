import * as core from "./interaction.c";
const state = core.clickState();
export function resetClick(): void {
  core.resetClick(state);
}
export function repeatedClick(
  tab: string, pane: number, path: string,
  event: { ctrlKey: boolean; shiftKey: boolean; altKey: boolean }
): boolean {
  return core.repeatedClick(state, tab, pane, path, event, Date.now());
}
