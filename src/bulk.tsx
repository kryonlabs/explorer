import { BulkPicker, chooseFiles, pickingFiles, closePicker } from "./bulk-picker";
import { readFiles } from "ziran/clipboard/clipboard";
import { filesystem } from "ziran/namespace/filesystem";
import { zoneDate } from "ziran/lua/os";
import { signal, readData, writeData } from "ziran";
import type { Element, KeyEvent } from "ziran";
import { batchView } from "./bulk.c";
import {
  currentTab,
  entryPath,
  isTrash,
  submitRenameNames,
  targets,
  mountedParents,
  networkRevision,
  openPrompt,
  error
} from "./store";
import {
  networkListing,
  networkRows,
  selectedLocations,
  remoteName,
  submitServerRenames,
  serverRenamePath
} from "./network";
import { serverEntry } from "./server-preview";
import { joinPath, parentPath, fileEntry, baseName, sortedEntries } from "./model";
import type { Entry } from "./model";
import { activePane, focusFiles } from "./navigation";
import { letterStart, bulkName, renameRule, ruleProblem } from "./rename";

export const bulkOpen = signal(false);
const modes = ["Number", "Case", "Insert", "Remove", "Replace", "Pattern", "Date"];
const revision = signal(0);
function refresh(): void {
  revision.value++;
}
const state = {
  items: [] as Entry[],
  paths: [] as string[],
  marked: [] as string[],
  drafts: {},
  rule: renameRule("Number"),
  server: false,
  focus: false,
  openedAt: 0,
  page: 0,
  problem: ""
};
let listingRevision = 0;
export function bulkKey(event: KeyEvent): boolean {
  if (
    state.server ||
    pickingFiles() ||
    event.altKey ||
    event.shiftKey ||
    !event.ctrlKey ||
    event.key.toLowerCase() !== "o"
  )
    return false;
  chooseFiles(state.paths);
  return true;
}
export function renameSelected(forceBulk = false): void {
  const tab = currentTab();
  if (!mountedParents[tab.cwd]) {
    if (forceBulk || targets().length > 1) openBulkRenamer();
    else openPrompt("rename", "");
    return;
  }
  const rows = networkRows(activePane.value, tab, networkListing(tab.cwd));
  const selection = selectedLocations(tab, rows);
  if (!selection.length) error.value = "Select server items to rename";
  else if (!forceBulk && selection.length === 1) remoteName(selection[0]);
  else
    openBulkRenamer(
      selection.map((item) => ({ ...serverEntry(item), path: item.uri })),
      true
    );
}

export function openBulkRenamer(initial?: Entry[], server = false): void {
  if (isTrash() || bulkOpen.value) return;
  const tab = currentTab();
  listingRevision = networkRevision.value;
  state.items = initial === undefined ? targets() : initial.slice();
  state.paths = state.items.map((item) => entryPath(tab, item));
  state.server = server;
  state.focus = state.items.length > 0;
  state.openedAt = Math.floor(Date.now() / 1000);
  const mode = readData("explorer", "last-renamer", "Number");
  state.rule = renameRule(modes.indexOf(mode) >= 0 ? mode : "Number");
  state.page = 0;
  state.problem = "";
  bulkOpen.value = true;
  if (!state.items.length) chooseFiles(state.paths);
}
function close(): void {
  closePicker();
  state.marked = [];
  state.drafts = {};
  state.items = [];
  state.paths = [];
  state.server = false;
  bulkOpen.value = false;
  focusFiles();
}
function replaceItems(items: Entry[], page: number): void {
  state.items = items;
  state.paths = items.map((item) => entryPath(currentTab(), item));
  state.page = page;
  state.focus = false;
  state.problem = "";
  refresh();
}
function addItems(added: Entry[]): void {
  replaceItems(state.items.concat(added), Math.floor(state.items.length / 5));
}
function fail(message: string): void {
  state.problem = message;
  refresh();
}
function addCopiedFiles(): void {
  const data = readFiles();
  if (!data.ok) {
    fail(data.message);
    return;
  }
  if (data.action === "cut") {
    fail("Copy files before adding them to the batch");
    return;
  }
  addBatchPaths(data.paths);
}
export function addBatchPaths(incoming: string[]): void {
  if (!bulkOpen.value || pickingFiles()) return;
  if (state.server) {
    fail("Select items in the mounted folder before starting Bulk Rename");
    return;
  }
  const added: Entry[] = [];
  const sources: string[] = [];
  for (const path of incoming) {
    if (state.paths.indexOf(path) >= 0 || sources.indexOf(path) >= 0) continue;
    if (path === "/" || path.charAt(0) !== "/") {
      fail("Choose local files or folders");
      return;
    }
    const result = filesystem({ action: "stat", path });
    if (!result.ok || !result.entry) {
      fail(result.ok ? "File unavailable" : result.message);
      return;
    }
    const entry = fileEntry(result.entry);
    entry.name = baseName(path);
    entry.path = path;
    added.push(entry);
    sources.push(path);
  }
  if (!added.length) {
    fail("These files are already in the batch");
    return;
  }
  addItems(added);
}
function effect(op: string, arg: any): void {
  if (op === "close") close();
  else if (op === "add") chooseFiles(state.paths);
  else if (op === "paste") addCopiedFiles();
  else if (op === "sort")
    replaceItems(
      sortedEntries(
        state.items.map((item, i) => ({ ...item, path: state.paths[i] })),
        "name",
        arg
      ),
      0
    );
  else if (op === "submit") {
    const problem = state.server
      ? submitServerRenames(state.items, state.paths, arg, listingRevision)
      : submitRenameNames(state.items, state.paths, arg);
    if (problem) fail(problem);
    else {
      writeData("explorer", "last-renamer", state.rule.mode);
      close();
    }
  }
}
export function BulkRenamer(): Element {
  if (pickingFiles()) return <BulkPicker add={addItems} />;
  revision.value;
  return batchView({
    state,
    refresh,
    effect,
    open: () => bulkOpen.value,
    renameRule,
    letterStart,
    bulkName,
    ruleProblem,
    zoneDate,
    serverRenamePath,
    joinPath,
    parentPath
  });
}
