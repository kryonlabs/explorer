export {
  explorerTitle, mayCloseWindow, confirmWindowClose,
  restoreLocalTabs, startLocalTabs, tickWindows
} from "./windows.c";

import * as windows from "./windows.c";

export function onDirectoryChanged(listener: (path: string) => void): void {
  windows.onDirectoryChanged(listener);
}

export function onLocalTabsChanged(listener: (
  folders: string[], active: number, split: number, other: number, ratio: number
) => void): void {
  windows.onLocalTabsChanged(listener);
}

export function closeWindows(all: boolean, confirmed = false): void {
  windows.closeWindows(all, confirmed);
}
