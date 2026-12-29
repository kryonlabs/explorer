import { sleeping, withdraw } from "./resident";
import {
  activePane,
  focusFiles,
  paneActive,
  paneTabs,
  restorePanes,
  split,
  splitRatio
} from "./navigation";
import { trackSize } from "./geometry";
import {
  desktopCapabilities,
  desktopRequest,
  pollWindows
} from "ziran/desktop/desktop";
import { deviceBusy } from "./devices";
import { serverQueue, networkAction } from "./network";
import {
  currentTab,
  makeDialog,
  openDialog,
  closeDialog,
  insideTrash,
  isTrash,
  virtualName,
  busy,
  queued,
  editingLocation,
  dialog,
  context,
  menuIndex,
  error,
  quitWindow
} from "./store";
import { baseName } from "./model";
import { preferencesOpen, fullTitle, titleSuffix, confirmClose } from "./preferences";
import { marksOpen } from "./marks";
import { bulkOpen } from "./bulk";
import { imagePreview } from "./artwork";

export function explorerTitle(): string {
  const path = currentTab().cwd;
  const folder = isTrash()
    ? "Trash"
    : virtualName(path) ||
      (fullTitle.value ? path : path === "/" ? "File System" : baseName(path));
  return titleSuffix.value ? folder + " — Explorer" : folder;
}
function working(): boolean {
  return (
    busy.value ||
    queued.value.length > 0 ||
    deviceBusy.value ||
    serverQueue.value.length > 0 ||
    !!networkAction.value
  );
}
function tabCount(): number {
  return paneTabs(0).length + (split.value ? paneTabs(1).length : 0);
}
export function mayCloseWindow(): boolean {
  return requestClose(false, false) && !withdraw();
}
function requestClose(all: boolean, confirmed: boolean, exiting = false): boolean {
  if (working()) {
    error.value = "Finish or cancel the current operation before closing this window";
    return false;
  }
  if (
    dialog.value.kind ||
    preferencesOpen.value ||
    bulkOpen.value ||
    marksOpen.value ||
    imagePreview.value ||
    editingLocation.value
  )
    return false;
  const count = tabCount();
  if (confirmClose.value && !confirmed && count > 1) {
    const request = makeDialog("closeWindow");
    request.title = all ? "Close all windows?" : "Close this window?";
    request.text = "This window has " + count + " open tabs.";
    request.index = count;
    request.value = all ? "all" : exiting ? "exit" : "";
    openDialog(request);
    return false;
  }
  trackSize(0, true);
  return true;
}
export function confirmWindowClose(): void {
  const request = dialog.value;
  if (request.kind !== "closeWindow") return;
  closeDialog();
  if (request.value === "exit") {
    if (requestClose(false, request.index === tabCount(), true)) quitWindow();
  } else closeWindows(request.value === "all", request.index === tabCount());
}
export function closeWindows(all: boolean, confirmed = false): void {
  if (!requestClose(all, confirmed)) return;
  if (!all && withdraw()) return;
  if (all) {
    const result = desktopRequest({ op: "closeWindows" });
    if (!result.ok) {
      error.value = result.message;
      return;
    }
  }
  quitWindow();
}
let enabled: boolean | undefined;
let last = -100;
let directoryListener: ((path: string) => void) | undefined;
let lastDirectory: string | undefined;

export function onDirectoryChanged(listener: (path: string) => void): void {
  directoryListener = listener;
  lastDirectory = undefined;
}

type LocalTabsListener = (
  folders: string[], active: number, split: number, other: number, ratio: number
) => void;
let tabsListener: LocalTabsListener | undefined;
type LocalLayout = {
  folders: string[];
  active: number;
  boundary: number;
  other: number;
  ratio: number;
};
let lastLayout: LocalLayout | undefined;
let initialLayout: LocalLayout | undefined;
let started = false;

export function onLocalTabsChanged(listener: LocalTabsListener): void {
  tabsListener = listener;
  lastLayout = undefined;
}

export function restoreLocalTabs(
  folders: string[], active: number, split: number, other: number, ratio: number
): void {
  if (!started) {
    initialLayout = { folders: folders.slice(), active, boundary: split, other, ratio };
    return;
  }
  restorePanes(folders, active, split, other, ratio);
  focusFiles();
}

// Preferences must be loaded before opening directories. A supplied layout
// belongs to this window and takes precedence over the process command line.
export function startLocalTabs(): boolean {
  started = true;
  const layout = initialLayout;
  initialLayout = undefined;
  if (!layout || !layout.folders.length) return false;
  restorePanes(layout.folders, layout.active, layout.boundary, layout.other, layout.ratio);
  return true;
}

function localFolder(path: string): boolean {
  return path.startsWith("/") && !insideTrash(path);
}

function reportLocalTabs(listener: LocalTabsListener): boolean {
  const folders: string[] = [];
  let left = 0;
  let right = 0;
  let boundary = 0;
  for (let pane = 0; pane < (split.value ? 2 : 1); pane++) {
    const list = paneTabs(pane);
    const selected = paneActive(pane);
    let current = folders.length;
    for (let i = 0; i < list.length; i++) {
      const path = list[i].cwd;
      if (!localFolder(path)) continue;
      if (i <= selected) current = folders.length;
      folders.push(path);
    }
    if (pane === 0) {
      left = current;
      boundary = folders.length;
    } else right = current;
  }
  // A pane containing only virtual tabs has no place in a local layout.
  if (!boundary) left = right;
  if (boundary === folders.length) boundary = 0;
  const active = boundary && activePane.value === 1 ? right : left;
  const other = !boundary ? 0 : activePane.value === 1 ? left : right;
  const ratio = splitRatio.value;
  const previous = lastLayout;
  if (
    previous && previous.active === active && previous.boundary === boundary &&
    previous.other === other && previous.ratio === ratio &&
    previous.folders.length === folders.length &&
    folders.every((path, i) => previous.folders[i] === path)
  ) return false;
  lastLayout = { folders, active, boundary, other, ratio };
  listener(folders.slice(), active, boundary, other, ratio);
  return true;
}

export function tickWindows(time: number): boolean {
  // Embedded hosts track the active tab independently of desktop window polling.
  let changed = false;
  if (directoryListener) {
    const path = currentTab().cwd;
    if (path !== lastDirectory) {
      lastDirectory = path;
      directoryListener(localFolder(path) ? path : "");
      changed = true;
    }
  }
  if (tabsListener && reportLocalTabs(tabsListener)) changed = true;
  // A host may update its title or other visible state inside either callback.
  return pollWindowGroup(time) || changed;
}

function pollWindowGroup(time: number): boolean {
  if (time - last < 100) return false;
  last = time;
  if (!sleeping()) trackSize(time);
  if (enabled === undefined) enabled = desktopCapabilities().windowGroup;
  if (!enabled) return false;
  const event = pollWindows({ op: "pollWindows" });
  if (!event.ok) {
    if (sleeping()) quitWindow();
    enabled = false;
    return false;
  }
  if (event.closeRequested && sleeping()) {
    quitWindow();
    return true;
  }
  // Consume the request immediately. A busy window must not close later when an edit ends.
  if (
    !event.closeRequested ||
    working() ||
    dialog.value.kind ||
    editingLocation.value ||
    context.value ||
    menuIndex.value ||
    preferencesOpen.value ||
    marksOpen.value ||
    bulkOpen.value ||
    imagePreview.value
  )
    return false;
  if (requestClose(false, false, true)) quitWindow();
  return true;
}
