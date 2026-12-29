import { withdraw } from "./resident";
import { deviceBusy } from "./devices";
import {
  currentListing,
  markLocations,
  networkRows,
  serverQueue,
  networkAction,
  remoteCommand,
  transferRemote
} from "./network";
import { focus, signal } from "ziran";

import {
  active,
  sidebarVisible,
  tabs,
  currentTab,
  clickRow,
  entryPath,
  mountedParents,
  editingLocation,
  newTab,
  prepareFolderTab,
  listingMessage,
  insideTrash,
  resolvePath,
  openFolderTab,
  closeTab,
  rememberClosed,
  transferSelection,
  busy,
  queued,
  makeDialog,
  openDialog,
  closeDialog,
  dialog,
  canOpenWindow,
  launchFolderWindow,
  error,
  status,
  disposeTab,
  tickTab,
  openSelectedFolders
} from "./store";
import type { Tab } from "./store";

type Pane = { tabs: Tab[]; active: number; status: string; error: string };

const parked = signal<Pane>({ tabs: [], active: 0, status: "", error: "" });
export const split = signal(false);
export const activePane = signal(0);
export const middleWindow = signal(false);
export function middleOpen(path: string): void {
  if (middleWindow.value) openFolderWindow(path);
  else openFolderTab(path);
}
export const splitRatio = signal(50);
export const treeVisible = signal(false);

export function toggleSidePane(tree: boolean): void {
  sidebarVisible.value = !sidebarVisible.value || treeVisible.value !== tree;
  treeVisible.value = tree;
}

function snapshot(): Pane {
  return {
    tabs: tabs.value,
    active: active.value,
    status: status.value,
    error: error.value
  };
}

function load(pane: Pane): void {
  tabs.value = pane.tabs;
  active.value = pane.active;
  status.value = pane.status;
  error.value = pane.error;
}

export function paneTabs(index: number): Tab[] {
  return index === activePane.value ? tabs.value : parked.value.tabs;
}

export function paneActive(index: number): number {
  return index === activePane.value ? active.value : parked.value.active;
}

export function paneTab(index: number): Tab {
  return paneTabs(index)[paneActive(index)];
}

function restoredPane(paths: string[], selected: number): Pane {
  const opened: Tab[] = [];
  let index = 0;
  for (let i = 0; i < paths.length; i++) {
    const path = paths[i];
    if (typeof path !== "string" || !path.startsWith("/")) continue;
    const folder = resolvePath("/", path);
    if (insideTrash(folder)) continue;
    const tab = prepareFolderTab(folder);
    if (!tab) continue;
    if (i <= selected) index = opened.length;
    opened.push(tab);
  }
  const message = opened.length ? listingMessage(opened[index]) : "";
  return { tabs: opened, active: index, status: message, error: "" };
}

// Build the replacement before releasing the old watches. Never forward a
// restored tab to another window or record startup tabs in the undo history.
export function restorePanes(
  folders: string[], selected: number, boundary: number, other: number, ratio: number
): void {
  const count = boundary > 0 && boundary < folders.length ? boundary : folders.length;
  const rightActive = selected >= count && count < folders.length;
  const left = restoredPane(folders.slice(0, count), rightActive ? other : selected);
  const right = restoredPane(folders.slice(count), (rightActive ? selected : other) - count);
  if (!left.tabs.length && !right.tabs.length) return;
  for (const tab of tabs.value) disposeTab(tab);
  for (const tab of parked.value.tabs) disposeTab(tab);
  const useRight = !left.tabs.length || (rightActive && right.tabs.length > 0);
  load(useRight ? right : left);
  parked.value = useRight ? left : right;
  split.value = parked.value.tabs.length > 0;
  activePane.value = useRight && split.value ? 1 : 0;
  if (ratio >= 1 && ratio <= 99) splitRatio.value = ratio;
}

export function activatePane(index: number): void {
  if (index === activePane.value || !split.value) {
    return;
  }
  const previous = snapshot();
  load(parked.value);
  parked.value = previous;
  activePane.value = index;
}

export function focusFiles(): void {
  focus("explorer-files-" + activePane.value);
}

export function otherPane(): void {
  if (split.value) {
    activatePane(1 - activePane.value);
    focusFiles();
  }
}

export function requestSplit(): void {
  const other = parked.value.tabs;
  if (!split.value) {
    toggleSplit();
    return;
  }
  if (other.length > 1) {
    const next = makeDialog("closePane");
    next.title = "Close " + other.length + " tabs?";
    next.text = "Closing the other pane will close all of its tabs.";
    next.names = other.map((tab) => tab.id);
    openDialog(next);
    return;
  }
  if (other.length) rememberClosed(other[0]);
  toggleSplit();
}

export function confirmClosePane(): void {
  const request = dialog.value;
  if (request.kind !== "closePane") return;
  closeDialog();
  const other = parked.value;
  if (!split.value || other.tabs.length !== request.names.length) return;
  for (let i = 0; i < other.tabs.length; i++)
    if (other.tabs[i].id !== request.names[i]) return;
  for (let i = 0; i < other.tabs.length; i++)
    if (i !== other.active) rememberClosed(other.tabs[i]);
  rememberClosed(other.tabs[other.active]);
  toggleSplit();
}

export function toggleSplit(): void {
  if (split.value) {
    for (let i = 0; i < parked.value.tabs.length; i++) {
      disposeTab(parked.value.tabs[i]);
    }
    parked.value = { tabs: [], active: 0, status: "", error: "" };
    activePane.value = 0;
    split.value = false;
  } else {
    const previous = snapshot();
    newTab(currentTab().cwd);
    if (tabs.value.length === previous.tabs.length) {
      return;
    }
    const fresh = currentTab();
    parked.value = { tabs: [fresh], active: 0, status: "", error: "" };
    load(previous);
    split.value = true;
  }
  focusFiles();
}

// Closing a background tab must leave the working folder and pane active.
export function closeTabAt(pane: number, index: number): void {
  if (!paneTabs(pane)[index]) return;
  const previous = activePane.value;
  activatePane(pane);
  if (tabs.value.length === 1) {
    closePaneTab();
    return;
  }
  closeTab(index);
  activatePane(previous);
  focusFiles();
}

export function closePaneTab(): void {
  if (
    !split.value &&
    tabs.value.length === 1 &&
    (busy.value ||
      queued.value.length ||
      deviceBusy.value ||
      serverQueue.value.length ||
      networkAction.value)
  ) {
    error.value = "Finish or cancel the current operation before closing this window";
    return;
  }
  if (!split.value && tabs.value.length === 1 && withdraw()) return;
  if (tabs.value.length === 1 && split.value) {
    rememberClosed(currentTab());
    disposeTab(currentTab());
    load(parked.value);
    parked.value = { tabs: [], active: 0, status: "", error: "" };
    split.value = false;
    activePane.value = 0;
  } else {
    closeTab();
  }
  focusFiles();
}

export function moveTabToOtherPane(): void {
  if (!split.value) {
    toggleSplit();
    if (!split.value) {
      return;
    }
  }
  const source = currentTab();
  if (tabs.value.length === 1) {
    // Keep both panes usable while transferring the original tab's history.
    newTab(source.cwd);
    if (tabs.value.length === 1) {
      return;
    }
  }
  const destination = parked.value;
  const next = destination.tabs.map((tab) => tab);
  next.push(source);
  parked.value = { tabs: next, active: next.length - 1, status: "", error: "" };
  const kept: Tab[] = [];
  for (let i = 0; i < tabs.value.length; i++) {
    if (tabs.value[i] !== source) {
      kept.push(tabs.value[i]);
    }
  }
  tabs.value = kept;
  active.value = Math.min(active.value, kept.length - 1);
  otherPane();
}

function selectReturnFolder(): boolean {
  const tab = currentTab();
  const child = tab.returnFolder;
  if (!child || dialog.value.kind || editingLocation.value) return false;
  const pane = activePane.value;
  if (mountedParents[tab.cwd]) {
    const listing = currentListing(tab.cwd);
    if (!listing) return false;
    if (!listing.message && !tab.remote) {
      const rows = networkRows(pane, tab, listing);
      const path = child.endsWith("/") ? child.slice(0, -1) : child;
      const index = rows.findIndex(
        (item) => item.browse && (item.uri === path || item.uri === path + "/")
      );
      if (index >= 0) {
        markLocations(rows, "row", index);
        focus("network-item-" + pane + "-" + index);
        return true;
      }
    }
  } else {
    if (tab.directory?.loading) return false;
    if (!tab.directory?.error && tab.anchor < 0) {
      const index = tab.entries.findIndex(
        (entry) => entry.kind === "dir" && entryPath(tab, entry) === child
      );
      if (index >= 0) {
        clickRow(index, false, false);
        focus("explorer-entry-" + pane + "-" + index);
        return true;
      }
    }
  }
  // A hidden or removed child must not become selected on a later refresh.
  tabs.value = tabs.value.map((item) =>
    item === tab ? { ...tab, returnFolder: undefined } : item
  );
  return true;
}

export function tickPanes(time: number): boolean {
  const selected = selectReturnFolder();
  if (!split.value) {
    return selected;
  }
  const pane = parked.value;
  let changed = false;
  const next: Tab[] = [];
  for (let i = 0; i < pane.tabs.length; i++) {
    const tab = tickTab(pane.tabs[i], time);
    changed = changed || tab !== pane.tabs[i];
    next.push(tab);
  }
  if (changed) {
    parked.value = {
      tabs: next,
      active: pane.active,
      status: pane.status,
      error: pane.error
    };
  }
  return changed || selected;
}

export function newWindow(fromSelection: boolean): void {
  if (fromSelection) {
    if (!remoteCommand(activePane.value, "openWindow")) openSelectedFolders(true);
  } else openFolderWindow(currentTab().cwd);
}

export function openFolderWindow(path: string): boolean {
  if (!canOpenWindow(path)) {
    error.value = "This location cannot be opened in an independent window";
    return false;
  }
  const result = launchFolderWindow(path);
  if (!result.ok) error.value = result.message;
  return result.ok;
}

export function canDetach(): boolean {
  return (
    !busy.value &&
    (tabs.value.length > 1 || split.value) &&
    !currentTab().searching &&
    canOpenWindow(currentTab().cwd)
  );
}

export function detachTab(): void {
  if (canDetach() && openFolderWindow(currentTab().cwd)) closePaneTab();
}

export function transferToOtherPane(move: boolean): void {
  if (!split.value) return;
  const destination = paneTab(1 - activePane.value).cwd;
  if (destination === currentTab().cwd && !currentTab().searching) {
    error.value = "Choose a different folder in the other pane";
    return;
  }
  if (!transferRemote(activePane.value, destination, move))
    transferSelection(destination, move);
}
