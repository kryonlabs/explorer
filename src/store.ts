import { focus, parseJson, readData, signal, writeData } from "ziran";
import { namespaceRequest } from "ziran/namespace/namespace";
import {
  containsText,
  lastOf,
  Entry,
  joinPath,
  Kind,
  listDir,
  matchPattern,
  parentPath,
  SortMode,
  sortEntries,
  ViewMode
} from "./model";

// Explorer application state. Tabs own their directory listing, history,
// selection and view settings; every mutation replaces the tab so signals
// stay the single source of truth. The ZX array runtime exposes push and map,
// so all trimming and reordering rebuild arrays with explicit loops.

export type Tab = {
  cwd: string;
  back: string[];
  forward: string[];
  entries: Entry[];
  selected: boolean[];
  focus: number;
  anchor: number;
  showHidden: boolean;
  sortMode: SortMode;
  sortReverse: boolean;
  viewMode: ViewMode;
  zoom: number;
  searching: boolean;
  searchQuery: string;
};

export type Clipboard = { mode: string; cwd: string; names: string[] };

export type Dialog = {
  kind: string;
  value: string;
  index: number;
  names: string[];
  title: string;
  lines: string[];
  text: string;
  note: string;
};

export function makeDialog(kind: string): Dialog {
  return {
    kind: kind,
    value: "",
    index: 0,
    names: [],
    title: "",
    lines: [],
    text: "",
    note: ""
  };
}

export type ContextMenu = { x: number; y: number; index: number } | null;

export const ZOOM_LEVELS = [16, 22, 28, 34, 40, 48, 56, 64, 72, 84, 96, 112];
const HISTORY_LIMIT = 64;
const SEARCH_RESULT_LIMIT = 512;
const SEARCH_DIR_LIMIT = 512;

function makeTab(cwd: string): Tab {
  return {
    cwd: cwd,
    back: [],
    forward: [],
    entries: [],
    selected: [],
    focus: 0,
    anchor: -1,
    showHidden: false,
    sortMode: "name",
    sortReverse: false,
    viewMode: "icons",
    zoom: 3,
    searching: false,
    searchQuery: ""
  };
}

export const tabs = signal<Tab[]>([makeTab("/")]);
export const active = signal(0);
export const clipboard = signal<Clipboard>({ mode: "", cwd: "", names: [] });
export const dialog = signal<Dialog>(makeDialog(""));
export const status = signal("Loading");
export const error = signal("");
export const sidebarVisible = signal(true);
export const menubarVisible = signal(true);
export const pathbarVisible = signal(true);
export const menuIndex = signal(0);
export const context = signal<ContextMenu>(null);
export const bookmarks = signal<string[]>(loadBookmarks());

export function currentTab(): Tab {
  return tabs.value[active.value];
}

let refreshFailure = "";

function commit(next: Tab, message: string, failure: string): void {
  const list = tabs.value.map((tab) => tab);
  list[active.value] = next;
  tabs.value = list;
  status.value = message;
  error.value = failure.length > 0 ? failure : refreshFailure;
  refreshFailure = "";
}

function loadBookmarks(): string[] {
  const stored = readData("explorer", "bookmarks", "{items: []}");
  const parsed = parseJson(stored);
  const out: string[] = [];
  if (parsed.ok && Array.isArray(parsed.value)) {
    for (let i = 0; i < parsed.value.length; i++) {
      const item = parsed.value[i];
      if (typeof item === "string") {
        out.push(item);
      }
    }
  }
  return out;
}

function saveBookmarks(): void {
  const items: { items: string[] } = { items: bookmarks.value };
  writeData("explorer", "bookmarks", JSON.stringify(items));
}

// Tab replacements reuse the shared view fields.

type TabFields = {
  cwd?: string;
  back?: string[];
  forward?: string[];
  entries?: Entry[];
  selected?: boolean[];
  focus?: number;
  anchor?: number;
  showHidden?: boolean;
  sortMode?: SortMode;
  sortReverse?: boolean;
  viewMode?: ViewMode;
  zoom?: number;
  searching?: boolean;
  searchQuery?: string;
};

function withFields(tab: Tab, fields: TabFields): Tab {
  return {
    cwd: fields.cwd === undefined ? tab.cwd : fields.cwd,
    back: fields.back === undefined ? tab.back : fields.back,
    forward: fields.forward === undefined ? tab.forward : fields.forward,
    entries: fields.entries === undefined ? tab.entries : fields.entries,
    selected: fields.selected === undefined ? tab.selected : fields.selected,
    focus: fields.focus === undefined ? tab.focus : fields.focus,
    anchor: fields.anchor === undefined ? tab.anchor : fields.anchor,
    showHidden: fields.showHidden === undefined ? tab.showHidden : fields.showHidden,
    sortMode: fields.sortMode === undefined ? tab.sortMode : fields.sortMode,
    sortReverse:
      fields.sortReverse === undefined ? tab.sortReverse : fields.sortReverse,
    viewMode: fields.viewMode === undefined ? tab.viewMode : fields.viewMode,
    zoom: fields.zoom === undefined ? tab.zoom : fields.zoom,
    searching: fields.searching === undefined ? tab.searching : fields.searching,
    searchQuery: fields.searchQuery === undefined ? tab.searchQuery : fields.searchQuery
  };
}

// Listing ------------------------------------------------------------------

export function refreshTab(tab: Tab): Tab {
  refreshFailure = "";
  const result = listDir(tab.cwd, tab.showHidden);
  if (!result.ok) {
    refreshFailure = result.error;
    return withFields(tab, {
      entries: [],
      selected: [],
      focus: 0,
      anchor: -1,
      searching: false
    });
  }
  const entries = sortEntries(result.entries, tab.sortMode, tab.sortReverse);
  // Selections survive a refresh by name.
  const kept: string[] = [];
  for (let i = 0; i < tab.entries.length; i++) {
    if (tab.selected[i]) {
      kept.push(tab.entries[i].name);
    }
  }
  const selected: boolean[] = [];
  for (let i = 0; i < entries.length; i++) {
    let found = false;
    for (let j = 0; j < kept.length; j++) {
      if (kept[j] === entries[i].name) {
        found = true;
        break;
      }
    }
    selected.push(found);
  }
  let focusRow = tab.focus;
  if (focusRow >= entries.length) {
    focusRow = entries.length - 1;
  }
  if (focusRow < 0) {
    focusRow = 0;
  }
  let anchor = tab.anchor;
  if (anchor >= entries.length) {
    anchor = entries.length - 1;
  }
  return withFields(tab, {
    entries: entries,
    selected: selected,
    focus: focusRow,
    anchor: anchor,
    searching: false
  });
}

export function selectionCount(selected: boolean[]): number {
  let count = 0;
  for (let i = 0; i < selected.length; i++) {
    if (selected[i]) {
      count++;
    }
  }
  return count;
}

function listingMessage(tab: Tab): string {
  const scope = tab.searching ? " in search results" : "";
  return (
    tab.entries.length +
    " items" +
    scope +
    ", " +
    selectionCount(tab.selected) +
    " selected"
  );
}

export function reload(): void {
  const next = refreshTab(currentTab());
  commit(next, listingMessage(next), "");
}

// Navigation -----------------------------------------------------------------

function normalize(path: string): string {
  const parts: string[] = [];
  let count = 0;
  let segment = "";
  for (let i = 0; i <= path.length; i++) {
    const token = i < path.length ? path.charAt(i) : "/";
    if (token === "/") {
      if (segment === "..") {
        if (count > 0) {
          count--;
        }
      } else if (segment.length > 0 && segment !== ".") {
        parts.push(segment);
        count++;
      }
      segment = "";
    } else {
      segment += token;
    }
  }
  let out = "";
  for (let i = 0; i < count; i++) {
    out += "/" + parts[i];
  }
  return out.length === 0 ? "/" : out;
}

export function resolvePath(base: string, input: string): string {
  if (input.length === 0) {
    return base;
  }
  if (input === "~" || input === "~/") {
    return "/";
  }
  if (input.charAt(0) === "~" && input.charAt(1) === "/") {
    return normalize("/" + input.slice(2));
  }
  if (input.charAt(0) === "/") {
    return normalize(input);
  }
  return normalize(base === "/" ? "/" + input : base + "/" + input);
}

function movedTab(tab: Tab, cwd: string, back: string[], forward: string[]): Tab {
  const moved = withFields(tab, {
    cwd: cwd,
    back: back,
    forward: forward,
    entries: [],
    selected: [],
    focus: 0,
    anchor: -1,
    searching: false
  });
  return refreshTab(moved);
}

export function navigate(path: string, track: boolean): void {
  const tab = currentTab();
  const target = resolvePath(tab.cwd, path);
  let back: string[] = [];
  const forward: string[] = [];
  if (track) {
    for (let i = 0; i < tab.back.length; i++) {
      back.push(tab.back[i]);
    }
    back.push(tab.cwd);
    if (back.length > HISTORY_LIMIT) {
      const trimmed: string[] = [];
      for (let i = back.length - HISTORY_LIMIT; i < back.length; i++) {
        trimmed.push(back[i]);
      }
      back = trimmed;
    }
  } else {
    for (let i = 0; i < tab.back.length; i++) {
      back.push(tab.back[i]);
    }
    for (let i = 0; i < tab.forward.length; i++) {
      forward.push(tab.forward[i]);
    }
  }
  const next = movedTab(tab, target, back, forward);
  commit(next, listingMessage(next), "");
}

export function navigateTracked(path: string): void {
  navigate(path, true);
}

function historyTab(tab: Tab, cwd: string, back: string[], forward: string[]): void {
  const next = movedTab(tab, cwd, back, forward);
  commit(next, listingMessage(next), "");
}

export function goBack(): void {
  const tab = currentTab();
  if (tab.back.length === 0) {
    return;
  }
  const target = tab.back[tab.back.length - 1];
  const back: string[] = [];
  for (let i = 0; i < tab.back.length - 1; i++) {
    back.push(tab.back[i]);
  }
  const forward: string[] = [];
  for (let i = 0; i < tab.forward.length; i++) {
    forward.push(tab.forward[i]);
  }
  forward.push(tab.cwd);
  historyTab(tab, target, back, forward);
}

export function goForward(): void {
  const tab = currentTab();
  if (tab.forward.length === 0) {
    return;
  }
  const target = tab.forward[tab.forward.length - 1];
  const forward: string[] = [];
  for (let i = 0; i < tab.forward.length - 1; i++) {
    forward.push(tab.forward[i]);
  }
  const back: string[] = [];
  for (let i = 0; i < tab.back.length; i++) {
    back.push(tab.back[i]);
  }
  back.push(tab.cwd);
  historyTab(tab, target, back, forward);
}

export function goUp(): void {
  navigateTracked(parentPath(currentTab().cwd));
}

export function goHome(): void {
  navigateTracked("/");
}

// Tabs -----------------------------------------------------------------------

export function newTab(path?: string): void {
  const fresh = refreshTab(makeTab(path === undefined ? currentTab().cwd : path));
  const list = tabs.value.map((item) => item);
  list.push(fresh);
  tabs.value = list;
  active.value = list.length - 1;
  status.value = listingMessage(fresh);
  error.value = "";
}

export function closeTab(): void {
  if (tabs.value.length === 1) {
    return;
  }
  const list: Tab[] = [];
  for (let i = 0; i < tabs.value.length; i++) {
    if (i !== active.value) {
      list.push(tabs.value[i]);
    }
  }
  tabs.value = list;
  if (active.value >= list.length) {
    active.value = list.length - 1;
  }
  status.value = listingMessage(currentTab());
}

export function switchTab(delta: number): void {
  const count = tabs.value.length;
  active.value = (active.value + delta + count) % count;
  status.value = listingMessage(currentTab());
}

export function selectTab(index: number): void {
  if (index >= 0 && index < tabs.value.length) {
    active.value = index;
    status.value = listingMessage(currentTab());
  }
}

// Selection and focus ----------------------------------------------------------

function selectionTab(
  tab: Tab,
  selected: boolean[],
  focusRow: number,
  anchor: number
): Tab {
  return withFields(tab, { selected: selected, focus: focusRow, anchor: anchor });
}

export function selectAll(): void {
  const tab = currentTab();
  const selected = tab.selected.map(() => true);
  const next = selectionTab(tab, selected, tab.focus, tab.anchor);
  commit(next, listingMessage(next), "");
}

export function invertSelection(): void {
  const tab = currentTab();
  const selected = tab.selected.map((value) => !value);
  const next = selectionTab(tab, selected, tab.focus, tab.anchor);
  commit(next, listingMessage(next), "");
}

export function clearSelection(): void {
  const tab = currentTab();
  const selected = tab.selected.map(() => false);
  const next = selectionTab(tab, selected, tab.focus, -1);
  commit(next, listingMessage(next), "");
}

export function selectPattern(pattern: string): void {
  const tab = currentTab();
  const selected: boolean[] = [];
  for (let i = 0; i < tab.selected.length; i++) {
    selected.push(false);
  }
  let count = 0;
  for (let i = 0; i < tab.entries.length; i++) {
    if (matchPattern(pattern, tab.entries[i].name)) {
      selected[i] = true;
      count++;
    }
  }
  const next = selectionTab(tab, selected, tab.focus, tab.anchor);
  commit(next, "Select " + pattern + ": " + count + " items", "");
}

export function clickRow(
  index: number,
  ctrl: boolean,
  shift: boolean,
  open: boolean
): void {
  const tab = currentTab();
  const selected: boolean[] = [];
  let anchor = tab.anchor;
  if (shift && tab.anchor >= 0) {
    for (let i = 0; i < tab.selected.length; i++) {
      selected.push(false);
    }
    const from = tab.anchor < index ? tab.anchor : index;
    const to = tab.anchor < index ? index : tab.anchor;
    for (let i = from; i <= to; i++) {
      selected[i] = true;
    }
  } else if (ctrl) {
    for (let i = 0; i < tab.selected.length; i++) {
      selected.push(tab.selected[i]);
    }
    selected[index] = !selected[index];
    anchor = index;
  } else {
    for (let i = 0; i < tab.selected.length; i++) {
      selected.push(false);
    }
    selected[index] = true;
    anchor = index;
  }
  const next = selectionTab(tab, selected, index, anchor);
  commit(next, listingMessage(next), "");
  if (open) {
    activate(index);
  }
}

export function moveFocus(delta: number, extend: boolean, toggle: boolean): void {
  const tab = currentTab();
  if (tab.entries.length === 0) {
    return;
  }
  let target = tab.focus + delta;
  if (target < 0) {
    target = 0;
  }
  if (target >= tab.entries.length) {
    target = tab.entries.length - 1;
  }
  const selected = tab.entries.map(() => false as boolean);
  for (let i = 0; i < tab.selected.length && i < selected.length; i++) {
    selected[i] = tab.selected[i];
  }
  let anchor = tab.anchor;
  if (extend && anchor >= 0) {
    const from = anchor < target ? anchor : target;
    const to = anchor < target ? target : anchor;
    for (let i = from; i <= to; i++) {
      selected[i] = true;
    }
  } else if (toggle) {
    if (selected[target]) {
      selected[target] = false;
    } else {
      selected[target] = true;
    }
    anchor = target;
  } else {
    for (let i = 0; i < selected.length; i++) {
      selected[i] = false;
    }
    selected[target] = true;
    anchor = target;
  }
  const next = selectionTab(tab, selected, target, anchor);
  commit(next, listingMessage(next), "");
}

export function focusHome(): void {
  moveTo(0);
}

export function focusEnd(): void {
  moveTo(currentTab().entries.length - 1);
}

function moveTo(target: number): void {
  const tab = currentTab();
  if (tab.entries.length === 0) {
    return;
  }
  const selected = tab.entries.map(() => false as boolean);
  selected[target] = true;
  const next = selectionTab(tab, selected, target, target);
  commit(next, listingMessage(next), "");
}

export function spaceToggle(): void {
  const tab = currentTab();
  if (tab.entries.length === 0) {
    return;
  }
  /* Selection arrays are rebuilt over the entries so index writes land. */
  const selected = tab.entries.map(() => false as boolean);
  for (let i = 0; i < tab.selected.length && i < selected.length; i++) {
    selected[i] = tab.selected[i];
  }
  const current = selected[tab.focus];
  if (current) {
    selected[tab.focus] = false;
  } else {
    selected[tab.focus] = true;
  }
  const next = selectionTab(tab, selected, tab.focus, tab.focus);
  commit(next, listingMessage(next), "");
}

export function firstSelected(): number {
  const tab = currentTab();
  for (let i = 0; i < tab.selected.length; i++) {
    if (tab.selected[i]) {
      return i;
    }
  }
  return -1;
}

export function selectedNames(): string[] {
  const tab = currentTab();
  const names: string[] = [];
  for (let i = 0; i < tab.entries.length; i++) {
    if (tab.selected[i]) {
      names.push(tab.entries[i].name);
    }
  }
  return names;
}

/* With no active selection the reference acts on the focused row. */
export function targetIndex(): number {
  const index = firstSelected();
  if (index >= 0) {
    return index;
  }
  const tab = currentTab();
  return tab.focus >= 0 && tab.focus < tab.entries.length ? tab.focus : -1;
}

export function selectedEntry(): Entry | undefined {
  const index = targetIndex();
  return index < 0 ? undefined : currentTab().entries[index];
}

// Opening entries and previews --------------------------------------------------

const PREVIEW_LIMIT = 64 * 1024;

export function entryPath(tab: Tab, entry: Entry): string {
  return entry.path === undefined ? joinPath(tab.cwd, entry.name) : entry.path;
}

export function activate(index: number): void {
  const tab = currentTab();
  if (index < 0 || index >= tab.entries.length) {
    return;
  }
  const entry = tab.entries[index];
  if (entry.kind === "dir") {
    navigateTracked(entryPath(tab, entry));
    return;
  }
  previewEntry(entry, entryPath(tab, entry));
}

function previewEntry(entry: Entry, path: string): void {
  const reply = namespaceRequest({ op: "read", path: path });
  if (!reply.ok) {
    openInfo(entry.name, ["Path: " + path, "Reading failed: " + reply.message]);
    return;
  }
  const full = reply.text === undefined ? "" : reply.text;
  if (full.length === 0) {
    openInfo(entry.name, ["Path: " + path, "Empty file"]);
    return;
  }
  const next = makeDialog("preview");
  next.title = entry.name;
  next.text = full.slice(0, PREVIEW_LIMIT);
  next.note = full.length > PREVIEW_LIMIT ? "Showing the first 64 KiB" : "";
  dialog.value = next;
  focus("explorer-preview");
}

export function previewFocused(): void {
  const tab = currentTab();
  if (tab.entries.length === 0) {
    return;
  }
  const entry = tab.entries[tab.focus];
  previewEntry(entry, entryPath(tab, entry));
}

export function openInfo(title: string, lines: string[]): void {
  const next = makeDialog("info");
  next.title = title;
  next.lines = lines;
  dialog.value = next;
  focus("explorer-dialog");
}

export function showProperties(): void {
  const tab = currentTab();
  const index = firstSelected();
  if (index < 0) {
    openInfo("Folder properties", ["Path: " + tab.cwd, "Items: " + tab.entries.length]);
    return;
  }
  const entry = tab.entries[index];
  const kindLabel =
    entry.kind === "dir" ? "Folder" : entry.kind === "file" ? "File" : "Special";
  openInfo(entry.name, [
    "Name: " + entry.name,
    "Type: " + kindLabel,
    "Size: " + entry.size + " bytes",
    "Path: " + entryPath(tab, entry)
  ]);
}

// View settings ------------------------------------------------------------------

export function setViewMode(mode: ViewMode): void {
  const next = withFields(currentTab(), { viewMode: mode });
  commit(next, "View: " + mode, "");
}

export function setSortMode(mode: SortMode): void {
  const tab = currentTab();
  const reversed = tab.sortMode === mode ? !tab.sortReverse : false;
  const next = refreshTab(withFields(tab, { sortMode: mode, sortReverse: reversed }));
  commit(next, "Sort: " + mode + (reversed ? " (reversed)" : ""), "");
}

export function toggleHidden(): void {
  const tab = currentTab();
  const next = refreshTab(withFields(tab, { showHidden: !tab.showHidden }));
  commit(next, (next.showHidden ? "Showing" : "Hiding") + " hidden files", "");
}

export function changeZoom(direction: number): void {
  const tab = currentTab();
  let level = direction === 0 ? 3 : tab.zoom + direction;
  if (level < 0) {
    level = 0;
  }
  if (level >= ZOOM_LEVELS.length) {
    level = ZOOM_LEVELS.length - 1;
  }
  const next = withFields(tab, { zoom: level });
  commit(next, "Icon size: " + ZOOM_LEVELS[level], "");
}

// File operations ------------------------------------------------------------------

function existsIn(dir: string, name: string): boolean {
  const result = listDir(dir, true);
  if (!result.ok) {
    return false;
  }
  for (let i = 0; i < result.entries.length; i++) {
    if (result.entries[i].name === name) {
      return true;
    }
  }
  return false;
}

function kindAt(dir: string, name: string): Kind {
  const result = listDir(dir, true);
  if (result.ok) {
    for (let i = 0; i < result.entries.length; i++) {
      if (result.entries[i].name === name) {
        return result.entries[i].kind;
      }
    }
  }
  return "file";
}

function copyFile(src: string, dst: string): string {
  const read = namespaceRequest({ op: "read", path: src });
  if (!read.ok) {
    return read.message;
  }
  const write = namespaceRequest({
    op: "write",
    path: dst,
    text: read.text === undefined ? "" : read.text
  });
  if (!write.ok) {
    return write.message;
  }
  return "";
}

function copyPath(src: string, dst: string, kind: Kind, depth: number): string {
  if (kind !== "dir") {
    return copyFile(src, dst);
  }
  if (depth > 16) {
    return "Directory tree is too deep to copy";
  }
  const made = namespaceRequest({ op: "mkdir", path: dst });
  if (!made.ok) {
    return made.message;
  }
  const listing = listDir(src, true);
  if (!listing.ok) {
    return listing.error;
  }
  for (let i = 0; i < listing.entries.length; i++) {
    const entry = listing.entries[i];
    const failure = copyPath(
      joinPath(src, entry.name),
      joinPath(dst, entry.name),
      entry.kind,
      depth + 1
    );
    if (failure.length > 0) {
      return failure;
    }
  }
  return "";
}

function removePath(path: string, kind: Kind, depth: number): string {
  if (kind !== "dir") {
    const reply = namespaceRequest({ op: "remove", path: path });
    return reply.ok ? "" : reply.message;
  }
  if (depth > 16) {
    return "Directory tree is too deep to delete";
  }
  const listing = listDir(path, true);
  if (!listing.ok) {
    return listing.error;
  }
  for (let i = 0; i < listing.entries.length; i++) {
    const entry = listing.entries[i];
    const failure = removePath(joinPath(path, entry.name), entry.kind, depth + 1);
    if (failure.length > 0) {
      return failure;
    }
  }
  const reply = namespaceRequest({ op: "remove", path: path });
  return reply.ok ? "" : reply.message;
}

export function createFolder(name: string): void {
  const reply = namespaceRequest({
    op: "mkdir",
    path: joinPath(currentTab().cwd, name)
  });

  if (!reply.ok) {
    commit(refreshTab(currentTab()), "Create folder failed", reply.message);
    return;
  }
  const refreshed = refreshTab(currentTab());
  commit(refreshed, "Created folder " + name, "");
}

export function createFile(name: string): void {
  const reply = namespaceRequest({
    op: "write",
    path: joinPath(currentTab().cwd, name),
    text: ""
  });
  if (!reply.ok) {
    commit(refreshTab(currentTab()), "Create file failed", reply.message);
    return;
  }
  const refreshed = refreshTab(currentTab());
  commit(refreshed, "Created file " + name, "");
}

export function renameSelected(name: string): void {
  const tab = currentTab();
  const index = targetIndex();
  if (index < 0) {
    return;
  }
  const entry = tab.entries[index];
  if (existsIn(tab.cwd, name)) {
    commit(refreshTab(tab), "Rename failed", name + " already exists");
    return;
  }
  const failure = copyPath(
    joinPath(tab.cwd, entry.name),
    joinPath(tab.cwd, name),
    entry.kind,
    0
  );
  if (failure.length > 0) {
    commit(refreshTab(tab), "Rename failed", failure);
    return;
  }
  const removed = removePath(joinPath(tab.cwd, entry.name), entry.kind, 0);
  if (removed.length > 0) {
    commit(refreshTab(tab), "Rename left the original in place", removed);
    return;
  }
  const refreshed = refreshTab(tab);
  commit(refreshed, "Renamed " + entry.name + " to " + name, "");
}

export function askDelete(): void {
  const names = selectedNames();
  if (names.length === 0) {
    /* The reference deletes the focused row when nothing is selected. */
    const entry = selectedEntry();
    if (entry === undefined) {
      return;
    }
    names.push(entry.name);
  }
  const next = makeDialog("delete");
  next.names = names;
  dialog.value = next;
  focus("explorer-dialog");
}

export function confirmDelete(names: string[]): void {
  const tab = currentTab();
  let failures = 0;
  let firstFailure = "";
  for (let i = 0; i < names.length; i++) {
    const failure = removePath(
      joinPath(tab.cwd, names[i]),
      kindAt(tab.cwd, names[i]),
      0
    );
    if (failure.length > 0) {
      failures++;
      if (firstFailure.length === 0) {
        firstFailure = failure;
      }
    }
  }
  const refreshed = refreshTab(tab);
  if (failures > 0) {
    commit(refreshed, "Delete failed for " + failures + " items", firstFailure);
    return;
  }
  commit(refreshed, "Deleted " + names.length + " items", "");
}

export function copySelection(cut: boolean): void {
  const names = selectedNames();
  if (names.length === 0) {
    return;
  }
  clipboard.value = { mode: cut ? "cut" : "copy", cwd: currentTab().cwd, names: names };
  status.value = (cut ? "Cut " : "Copied ") + names.length + " items";
}

export function paste(): void {
  const tab = currentTab();
  const board = clipboard.value;
  if (board.mode.length === 0) {
    return;
  }
  let failures = 0;
  let firstFailure = "";
  for (let i = 0; i < board.names.length; i++) {
    const name = board.names[i];
    if (existsIn(tab.cwd, name)) {
      failures++;
      if (firstFailure.length === 0) {
        firstFailure = name + " already exists";
      }
      continue;
    }
    const failure = copyPath(
      joinPath(board.cwd, name),
      joinPath(tab.cwd, name),
      kindAt(board.cwd, name),
      0
    );
    if (failure.length > 0) {
      failures++;
      if (firstFailure.length === 0) {
        firstFailure = failure;
      }
    }
  }
  if (board.mode === "cut" && failures === 0) {
    for (let i = 0; i < board.names.length; i++) {
      const failure = removePath(
        joinPath(board.cwd, board.names[i]),
        kindAt(board.cwd, board.names[i]),
        0
      );
      if (failure.length > 0) {
        failures++;
        if (firstFailure.length === 0) {
          firstFailure = failure;
        }
      }
    }
    clipboard.value = { mode: "", cwd: "", names: [] };
  }
  const refreshed = refreshTab(tab);
  if (failures > 0) {
    commit(refreshed, "Paste failed for " + failures + " items", firstFailure);
    return;
  }
  commit(refreshed, "Pasted " + board.names.length + " items", "");
}

export function duplicateSelection(): void {
  const tab = currentTab();
  const entry = selectedEntry();
  if (entry === undefined) {
    return;
  }
  let candidate = duplicateName(entry.name);
  while (existsIn(tab.cwd, candidate)) {
    candidate = duplicateName(candidate);
  }
  const failure = copyPath(
    joinPath(tab.cwd, entry.name),
    joinPath(tab.cwd, candidate),
    entry.kind,
    0
  );
  const refreshed = refreshTab(tab);
  if (failure.length > 0) {
    commit(refreshed, "Duplicate failed", failure);
    return;
  }
  commit(refreshed, "Duplicated to " + candidate, "");
}

function duplicateName(name: string): string {
  const cut = lastOf(name, ".");
  if (cut <= 0) {
    return name + " copy";
  }
  return name.slice(0, cut) + " copy" + name.slice(cut);
}

// Search ---------------------------------------------------------------------

export function runSearch(query: string): void {
  const tab = currentTab();
  const results: Entry[] = [];
  const pending: string[] = [];
  let head = 0;
  let visited = 0;
  pending.push(tab.cwd);
  while (
    head < pending.length &&
    visited < SEARCH_DIR_LIMIT &&
    results.length < SEARCH_RESULT_LIMIT
  ) {
    const at = pending[head];
    head++;
    visited++;
    const listing = listDir(at, true);
    if (!listing.ok) {
      continue;
    }
    for (let i = 0; i < listing.entries.length; i++) {
      const entry = listing.entries[i];
      const path = joinPath(at, entry.name);
      if (results.length < SEARCH_RESULT_LIMIT && containsText(entry.name, query)) {
        const found: Entry = { name: entry.name, kind: entry.kind, size: entry.size };
        found.path = path;
        results.push(found);
      }
      if (entry.kind === "dir" && pending.length < SEARCH_DIR_LIMIT) {
        pending.push(path);
      }
    }
  }
  const searched = withFields(tab, {
    entries: results,
    selected: results.map(() => false),
    focus: 0,
    anchor: -1,
    searching: true,
    searchQuery: query
  });
  commit(
    searched,
    "Search " + query + ": " + results.length + " results in " + tab.cwd,
    ""
  );
}

// Bookmarks -------------------------------------------------------------------

export function addBookmarks(): void {
  const tab = currentTab();
  const marks = bookmarks.value.map((item) => item);
  let added = 0;
  const names = selectedNames();
  if (names.length === 0) {
    marks.push(tab.cwd);
    added++;
  } else {
    for (let i = 0; i < names.length; i++) {
      const entry = selectedDirEntry(tab, names[i]);
      if (entry !== null) {
        marks.push(joinPath(tab.cwd, names[i]));
        added++;
      }
    }
  }
  bookmarks.value = marks;
  saveBookmarks();
  status.value = "Added " + added + " bookmarks";
}

function selectedDirEntry(tab: Tab, name: string): string | null {
  for (let i = 0; i < tab.entries.length; i++) {
    if (tab.entries[i].name === name && tab.entries[i].kind === "dir") {
      return name;
    }
  }
  return null;
}

export function removeBookmark(index: number): void {
  if (index < 0 || index >= bookmarks.value.length) {
    return;
  }
  const marks: string[] = [];
  for (let i = 0; i < bookmarks.value.length; i++) {
    if (i !== index) {
      marks.push(bookmarks.value[i]);
    }
  }
  bookmarks.value = marks;
  saveBookmarks();
  status.value = "Removed bookmark";
}

export function moveBookmark(index: number, delta: number): void {
  const target = index + delta;
  if (index < 0 || index >= bookmarks.value.length) {
    return;
  }
  if (target < 0 || target >= bookmarks.value.length) {
    return;
  }
  const marks = bookmarks.value.map((item) => item);
  const swap = marks[index];
  marks[index] = marks[target];
  marks[target] = swap;
  bookmarks.value = marks;
  saveBookmarks();
}

export function renameBookmark(index: number, value: string): void {
  if (index < 0 || index >= bookmarks.value.length) {
    return;
  }
  const marks = bookmarks.value.map((item) => item);
  marks[index] = value;
  bookmarks.value = marks;
  saveBookmarks();
  status.value = "Renamed bookmark";
}

// Dialog helpers ---------------------------------------------------------------

const INPUT_DIALOGS = "location folder file rename search pattern bookmarkRename";

export function openDialog(next: Dialog): void {
  dialog.value = next;
  focus(
    INPUT_DIALOGS.indexOf(next.kind + " ") >= 0
      ? "explorer-dialog-input"
      : "explorer-dialog"
  );
}

export function closeDialog(): void {
  dialog.value = makeDialog("");
  focus("explorer-view");
}

export function openContextMenu(x: number, y: number, index: number): void {
  context.value = { x: x, y: y, index: index };
}

export function closeContextMenu(): void {
  context.value = null;
}

export function setMenuIndex(index: number): void {
  menuIndex.value = index;
}

export function toggleSidebar(): void {
  sidebarVisible.value = !sidebarVisible.value;
}

export function toggleMenubar(): void {
  menubarVisible.value = !menubarVisible.value;
}

export function togglePathbar(): void {
  pathbarVisible.value = !pathbarVisible.value;
}

export function quitWindow(): void {
  status.value = "Closing windows is handled by the native host";
}

// Prompts ------------------------------------------------------------------

export const promptValue = signal("");

export function openPrompt(
  kind: "location" | "folder" | "file" | "rename" | "search" | "pattern",
  initial: string
): void {
  promptValue.value = initial;
  const next = makeDialog(kind);
  next.value = initial;
  dialog.value = next;
  focus("explorer-dialog-input");
}

export function openBookmarkRename(index: number): void {
  if (index < 0 || index >= bookmarks.value.length) {
    return;
  }
  promptValue.value = bookmarks.value[index];
  const next = makeDialog("bookmarkRename");
  next.value = bookmarks.value[index];
  next.index = index;
  dialog.value = next;
  focus("explorer-dialog-input");
}

export function commitPrompt(value: string): void {
  const current = dialog.value;
  if (current.kind === "") {
    return;
  }
  closeDialog();
  if (current.kind === "location") {
    navigateTracked(resolvePath(currentTab().cwd, value));
  } else if (current.kind === "folder") {
    createFolder(value);
  } else if (current.kind === "file") {
    createFile(value);
  } else if (current.kind === "rename") {
    renameSelected(value);
  } else if (current.kind === "search") {
    runSearch(value);
  } else if (current.kind === "pattern") {
    selectPattern(value);
  } else if (current.kind === "bookmarkRename") {
    renameBookmark(current.index, value);
  }
}

export function pendingCapabilities(): string[] {
  const pending = [
    "Trash and restore (needs a trash C module)",
    "Operation undo/redo history",
    "File watching for automatic reload",
    "Thumbnails and binary image previews",
    "MIME open-with delegation",
    "Modified-time column (needs a stat capability)",
    "Split view, tree sidebar and new windows"
  ];
  return pending;
}
