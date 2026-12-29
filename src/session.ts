import { parseJson, readData, signal, writeData } from "ziran";
import { desktopCapabilities } from "ziran/desktop/desktop";
import { env } from "ziran/process/command";
import {
  activatePane,
  activePane,
  paneActive,
  paneTabs,
  split,
  splitRatio,
  toggleSplit
} from "./navigation";
import {
  error,
  navigate,
  newTab,
  selectTab,
  tabs,
  isTrashPath,
  resolveTrash,
  COMPUTER,
  NETWORK,
  RECENT
} from "./store";

type SavedPane = { paths: string[]; active: number };
type Session = { root: string; panes: SavedPane[]; active: number; ratio: number };
export const reopen = signal(false);
const root = env("ZX_NAMESPACE_ROOT") || "";
let previous = "";
let last = -500;

export function saveSession(time: number): void {
  if (!reopen.value || time - last < 500) return;
  last = time;
  const panes: SavedPane[] = [];
  for (let i = 0; i < (split.value ? 2 : 1); i++) {
    const paths: string[] = [];
    const list = paneTabs(i);
    let current = 0;
    for (let j = 0; j < list.length; j++) {
      const cwd = list[j].cwd;
      const path = isTrashPath(cwd) ? "trash:///" : cwd;
      if (
        path.charAt(0) !== "/" &&
        path !== "trash:///" &&
        path !== COMPUTER &&
        path !== NETWORK &&
        path !== RECENT
      )
        continue;
      if (j <= paneActive(i)) current = paths.length;
      paths.push(path);
    }
    panes.push({ paths, active: current });
  }
  const session: Session = {
    root,
    panes,
    active: activePane.value,
    ratio: splitRatio.value
  };
  const data = JSON.stringify(session);
  if (data === previous) return;
  writeData("explorer", "session", data);
  previous = data;
}

export function toggleSession(): void {
  reopen.value = !reopen.value;
  previous = "";
  last = -500;
  if (reopen.value) saveSession(0);
  else writeData("explorer", "session", "{}");
}

function openPane(pane: SavedPane): boolean {
  if (!pane || !Array.isArray(pane.paths)) return false;
  let count = 0;
  let selected = 0;
  for (let i = 0; i < pane.paths.length; i++) {
    let path = pane.paths[i];
    if (typeof path !== "string") continue;
    if (path === "trash:///") {
      path = resolveTrash();
      if (!path) {
        error.value = "";
        continue;
      }
    } else if (path.charAt(0) !== "/") {
      const caps = desktopCapabilities();
      if (!(
        (path === NETWORK && caps.network) ||
        (path === COMPUTER && caps.devices) ||
        (path === RECENT && caps.recent)
      ))
        continue;
    }
    if (count === 0) navigate(path, false);
    else newTab(path);
    if (error.value) {
      error.value = "";
      continue;
    }
    if (i <= pane.active) selected = count;
    count++;
  }
  if (count) selectTab(selected);
  return count > 0;
}

export function restoreSession(): boolean {
  if (!reopen.value || tabs.value.length !== 1) return false;
  const parsed = parseJson(readData("explorer", "session", "{}"));
  if (!parsed.ok || !parsed.value) return false;
  const saved = parsed.value as Session;
  if (saved.root !== root || !Array.isArray(saved.panes)) return false;
  if (typeof saved.ratio === "number" && saved.ratio >= 25 && saved.ratio <= 75)
    splitRatio.value = saved.ratio;
  if (!openPane(saved.panes[0])) return openPane(saved.panes[1]);
  if (saved.panes.length > 1) {
    toggleSplit();
    if (split.value) {
      activatePane(1);
      if (!openPane(saved.panes[1])) {
        activatePane(0);
        toggleSplit();
      } else if (saved.active !== 1) activatePane(0);
    }
  }
  return true;
}
