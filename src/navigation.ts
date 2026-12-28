import { transferRemote } from "./network";
import { focus, signal } from "ziran";
import { desktopCapabilities, desktopRequest } from "ziran/desktop/desktop";
import {
  active,
  sidebarVisible,
  tabs,
  currentTab,
  newTab,
  closeTab,
  rememberClosed,
  transferSelection,
  busy,
  isTrash,
  error,
  status,
  disposeTab,
  tickTab,
  entryPath,
  selectedEntry
} from "./store";
import type { Tab } from "./store";

type Pane = { tabs: Tab[]; active: number; status: string; error: string };

const parked = signal<Pane>({ tabs: [], active: 0, status: "", error: "" });
export const split = signal(false);
export const activePane = signal(0);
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

export function closePaneTab(): void {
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

export function tickPanes(time: number): boolean {
  if (!split.value) {
    return false;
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
  return changed;
}

export function newWindow(fromSelection: boolean): void {
  const entry = selectedEntry();
  const path =
    fromSelection && entry !== undefined && entry.kind === "dir"
      ? entryPath(currentTab(), entry)
      : currentTab().cwd;
  openFolderWindow(path);
}

export function openFolderWindow(path: string): boolean {
  if (!desktopCapabilities().newWindow || path.charAt(0) !== "/") {
    error.value = "This location cannot be opened in an independent window";
    return false;
  }
  const result = desktopRequest({ op: "newWindow", path });
  if (!result.ok) error.value = result.message;
  return result.ok;
}

export function canDetach(): boolean {
  return (
    !busy.value &&
    (tabs.value.length > 1 || split.value) &&
    !currentTab().searching &&
    !isTrash() &&
    currentTab().cwd.charAt(0) === "/" &&
    desktopCapabilities().newWindow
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
