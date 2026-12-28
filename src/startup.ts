import { argv } from "ziran/process/command";
import { filesystem } from "ziran/namespace/filesystem";
import { baseName, fileEntry, parentPath } from "./model";
import type { Entry } from "./model";
import { openBulkRenamer } from "./bulk";
import {
  active,
  virtualName,
  currentTab,
  entryPath,
  error,
  homeDirectory,
  newTab,
  reload,
  resolvePath,
  selectTab,
  tabs,
  toggleHidden
} from "./store";

type Folder = {
  path: string;
  wanted: Record<string, boolean>;
  hidden: boolean;
  tab: string;
};
let pending: Folder[] = [];

// Build selections only after the listing has settled, including entries on later pages.
export function tickStartup(): boolean {
  if (!pending.length) return false;
  const waiting: Folder[] = [];
  const list = tabs.value.map((item) => item);
  let changed = false;
  for (let j = 0; j < pending.length; j++) {
    const folder = pending[j];
    for (let i = 0; i < list.length; i++) {
      const tab = list[i];
      if (tab.id !== folder.tab || tab.cwd !== folder.path || tab.searching) continue;
      if (tab.directory && tab.directory.loading) {
        waiting.push(folder);
        break;
      }
      const selected: boolean[] = [];
      let focus = -1;
      for (let k = 0; k < tab.entries.length; k++) {
        const mark = folder.wanted[entryPath(tab, tab.entries[k])] === true;
        selected.push(mark);
        if (mark && focus < 0) focus = k;
      }
      if (focus >= 0) {
        list[i] = { ...tab, selected, focus, anchor: focus };
        changed = true;
      }
      break;
    }
  }
  pending = waiting;
  if (changed) {
    tabs.value = list;
    selectTab(active.value);
  }
  return changed;
}

export function startExplorer(): void {
  const args = argv();
  const folders: Folder[] = [];
  const items: Entry[] = [];
  let select = false;
  let bulk = false;
  let failure = "";
  let literal = false;
  for (let i = 1; i < args.length; i++) {
    const word = args[i];
    if (!literal && word === "--") {
      literal = true;
      continue;
    }
    if (
      !literal &&
      (word === "--select" || word === "--bulk-rename" || word === "-B")
    ) {
      select = true;
      if (word !== "--select") bulk = true;
      continue;
    }
    if (
      !literal &&
      (word === "--location" || word === "--new-window" || word === "--new-tab")
    )
      continue;
    if (virtualName(word)) {
      folders.push({ path: word, wanted: {}, hidden: false, tab: "" });
      continue;
    }
    if (word.charAt(0) !== "/" && word.charAt(0) !== "~") continue;
    const path = resolvePath(homeDirectory, word);
    const result = filesystem({ action: "stat", path });
    if (!result.ok || !result.entry) {
      failure = path + ": " + (result.ok ? "Not found" : result.message);
      continue;
    }
    const item = fileEntry(result.entry);
    const reveal = path !== "/" && (select || item.kind !== "dir");
    const dir = reveal ? parentPath(path) : path;
    let folder: Folder | undefined;
    for (let k = 0; k < folders.length; k++)
      if (folders[k].path === dir) folder = folders[k];
    if (!folder) {
      folder = { path: dir, wanted: {}, hidden: false, tab: "" };
      folders.push(folder);
    }
    if (reveal && !folder.wanted[path]) {
      item.name = baseName(path);
      item.path = path;
      folder.wanted[path] = true;
      if (item.name.charAt(0) === ".") folder.hidden = true;
      items.push(item);
    }
  }
  if (!folders.length) reload();
  for (let i = 0; i < folders.length; i++) {
    const folder = folders[i];
    if (i === 0) {
      tabs.value = [{ ...currentTab(), cwd: folder.path }];
      reload();
    } else newTab(folder.path);
    if (error.value) {
      failure = error.value;
      continue;
    }
    if (folder.hidden && !currentTab().showHidden) toggleHidden();
    folder.tab = currentTab().id;
    pending.push(folder);
  }
  if (folders.length) selectTab(0);
  tickStartup();
  if (failure) error.value = failure;
  else if (bulk && items.length) openBulkRenamer(items);
}
