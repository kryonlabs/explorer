import {
  guestApps,
  restricted,
  guestHandlers,
  launchGuest,
  saveGuestDefault,
  pollGuestApps
} from "./guest-apps";
import { forgetBookmarkShortcut } from "./bindings";
import { planRenames } from "./rename-plan";
import { directCopy, copyMode, allowParallelCopy, mountedDevices } from "./copy-policy";
import { closeBranches, tickBranches, refreshBranches, expandedRows } from "./expanded";
import type { Branch } from "./expanded";
import {
  gtkBookmarks,
  localFilePath,
  serverAddress,
  bookmarkAddress,
  userFolders
} from "./locations";
import { toLower, hiddenNames, isHidden } from "./model";
import { expandedName, renameSelection } from "./rename";
import { close, focus, parseJson, readData, signal, writeData } from "ziran";
import { env } from "ziran/process/command";
import { filesystem, FileEntry } from "ziran/namespace/filesystem";
import {
  Directory,
  openDirectory,
  closeDirectory,
  tickDirectory,
  refreshDirectory
} from "ziran/namespace/directory";
import {
  startFileJob,
  stepFileJob,
  reverseFileJob,
  cancelFileJob,
  FileJob,
  FileTask
} from "ziran/namespace/operations";
import {
  desktopHandlers,
  desktopRequest,
  desktopCapabilities,
  recentFiles,
  inspectLauncher,
  chooseHandler
} from "ziran/desktop/desktop";
import type {
  NetworkLocation,
  DesktopHandler,
  DesktopLocation
} from "ziran/desktop/desktop";
import { writeFiles } from "ziran/clipboard/clipboard";
import {
  byteCount,
  formatSize,
  addAllocation,
  appendSizes,
  searchKey,
  searchMatches,
  permissions,
  modifiedLabel,
  sortedEntries,
  entryType,
  lastOf,
  Entry,
  joinPath,
  baseName,
  directoryEntries,
  fileEntry,
  listDir,
  matchSelectionPattern,
  parentPath,
  SortMode,
  ViewMode
} from "./model";

// Explorer application state. Tabs own their directory listing, history,
// selection and view settings; every mutation replaces the tab so signals
// stay the single source of truth. The ZX array runtime exposes push and map,
// so all trimming and reordering rebuild arrays with explicit loops.

export type RemoteResults = {
  locations: NetworkLocation[];
  message: string;
  parents: Record<string, string>;
  names: Record<string, string>;
  revision: number;
};

type Search = {
  remote?: RemoteResults;
  query: string;
  accents: boolean;
  sensitive: boolean;
  pending: string[];
  head: number;
  cursor: number;
  skipped: number;
  failure: string;
};

export type RemoteSelection = {
  selected: Record<string, boolean>;
  focus: string;
  anchor: string;
};
export type Tab = {
  remote?: RemoteSelection;
  returnFolder?: string;
  branches?: Branch[];
  id: string;
  seenChanges: number;
  directory?: Directory;
  hiddenRows?: number;
  search?: Search;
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
  zoomLevels: number[];
  searching: boolean;
  recursive: boolean;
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
  replacement?: string;
  merge?: string;
  mergeTarget?: string;
  textSelection?: string;
  patternCase?: boolean;
  patternAccents?: boolean;
  renameItem?: Entry;
  propertyItems?: Entry[];
  propertySelection?: Entry[];
  remoteItems?: NetworkLocation[];
  applications?: DesktopHandler[];
  chooseDefault?: boolean;
  confirmDownloads?: () => void;
  toTrash?: boolean;
  folderTarget?: "tab" | "window";
  launcherLink?: boolean;
  volumePath?: string;
  nestedConflict?: number;
  mergeable?: boolean;
  replaceable?: boolean;
  foldersOnly?: boolean;
  filesOnly?: boolean;
  modes?: number[];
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

export type ContextScope =
  | "tree"
  | "devices"
  | "place"
  | "places"
  | "status"
  | "remote"
  | "files"
  | "tabs"
  | "back"
  | "forward"
  | "bookmarks"
  | "bookmark";
export type ContextMenu = MenuState | null;
type MenuState = {
  x: number;
  y: number;
  index: number;
  scope: ContextScope;
  branch?: Entry;
  actionGroup?: string;
  applications?: {
    remote?: NetworkLocation;
    path: string;
    defaults: string;
    alternatives: DesktopHandler[];
  };
};

export const ZOOM_LEVELS = [
  16, 22, 28, 34, 40, 48, 56, 64, 72, 84, 96, 112, 128, 160, 192, 256, 512, 1024
];
const DEFAULT_ZOOM = 6;
const HISTORY_LIMIT = 64;
export const includeSubfolders = signal(true);
export const includeServerSubfolders = signal(true);
export function serverPath(path: string): boolean {
  return (
    !!mountedParents[path] ||
    mountedDevices.value.some(
      (device) =>
        !!device.uri &&
        !!device.path &&
        (path === device.path || path.startsWith(device.path + "/"))
    )
  );
}
export function searchSubfolders(): boolean {
  return serverPath(currentTab().cwd)
    ? includeServerSubfolders.value
    : includeSubfolders.value;
}
export function toggleSearchSubfolders(): void {
  const pref = serverPath(currentTab().cwd)
    ? includeServerSubfolders
    : includeSubfolders;
  pref.value = !pref.value;
}
export const matchAccents = signal(false);
export const matchCase = signal(false);

let nextTabId = 0;
// Both panes see local commits even on a host without a directory watch.
let fileChanges = 0;
export function localFilesChanged(): void {
  fileChanges++;
}

function makeTab(cwd: string): Tab {
  nextTabId++;
  return {
    id: "tab-" + nextTabId,
    seenChanges: fileChanges,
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
    zoom: DEFAULT_ZOOM,
    zoomLevels: [DEFAULT_ZOOM, DEFAULT_ZOOM, DEFAULT_ZOOM],
    searching: false,
    recursive: true,
    searchQuery: ""
  };
}

// Only the desktop's full namespace uses host paths. In a restricted
// namespace, Home and all places stay relative to the configured root.
function homePath(): string {
  const guest = env("ZX_NAMESPACE_HOME");
  if (guest !== null && guest.charAt(0) === "/") {
    return normalize(guest);
  }
  if (env("ZX_NAMESPACE_ROOT") === "/") {
    const path = env("HOME");
    if (path !== null && path.charAt(0) === "/") {
      return normalize(path);
    }
  }
  return "/";
}

export const homeDirectory = homePath();
function configDirectory(): string {
  const config = env("XDG_CONFIG_HOME");
  return config && config.charAt(0) === "/"
    ? config
    : joinPath(homeDirectory, ".config");
}
function configuredFolders(): Record<string, string> {
  if (env("ZX_NAMESPACE_ROOT") !== "/" || env("ZX_NAMESPACE_HOME")) return {};
  const result = filesystem({
    action: "text",
    path: joinPath(configDirectory(), "user-dirs.dirs")
  });
  return result.ok ? userFolders(result.text || "", homeDirectory) : {};
}
const configured = configuredFolders();
export function userFolder(key: string, name: string): string {
  const path = configured["XDG_" + key + "_DIR"];
  if (!path) return joinPath(homeDirectory, name);
  const folder = normalize(path);
  return folder === homeDirectory ? "" : folder;
}
export const desktopFolder = userFolder("DESKTOP", "Desktop");
export const templateFolder = userFolder("TEMPLATES", "Templates");

let trashFolder = "";
export const tabs = signal<Tab[]>([makeTab(homeDirectory)]);
export const active = signal(0);
export const clipboard = signal<Clipboard>({ mode: "", cwd: "", names: [] });
export const dialog = signal<Dialog>(makeDialog(""));
export const status = signal("");
export const error = signal("");
export const sidebarVisible = signal(true);
export const menubarVisible = signal(true);
export const locationBar = signal<"buttons" | "entry" | "hidden">("entry");
export const locationText = signal("");
export const editingLocation = signal(false);

export function editLocation(): void {
  locationText.value = currentTab().cwd;
  editingLocation.value = true;
  focus("explorer-address");
}

export const menuIndex = signal(0);
export const context = signal<ContextMenu>(null);
const bookmarkLabels = signal<Record<string, string>>({});
export const hiddenBookmarks = signal<string[]>([]);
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
  const stored = readData("explorer", "bookmarks", ' {"items": []}');
  const parsed = parseJson(stored);
  const out: string[] = [];
  if (!parsed.ok || parsed.value === null || typeof parsed.value !== "object") {
    return out;
  }
  const saved = parsed.value as {
    items?: string[];
    labels?: Record<string, string>;
    hidden?: string[];
  };
  const labels: Record<string, string> = {};
  const names = saved.labels;
  const values = Array.isArray(parsed.value) ? parsed.value : saved.items;
  if (Array.isArray(values)) {
    for (let i = 0; i < values.length; i++) {
      const item = values[i];
      if (typeof item === "string" && bookmarkAddress(item)) {
        out.push(item);
        if (
          names !== null &&
          typeof names === "object" &&
          typeof names[item] === "string"
        ) {
          labels[item] = names[item];
        }
      }
    }
  }
  const hidden = saved.hidden;
  if (Array.isArray(hidden))
    hiddenBookmarks.value = out.filter((path) => hidden.indexOf(path) >= 0);
  bookmarkLabels.value = labels;
  return out;
}

export function bookmarkLabel(path: string, compact: boolean): string {
  const label = bookmarkLabels.value[path];
  if (typeof label === "string" && label.length > 0) {
    return label;
  }
  if (!compact) return path;
  if (path === "/") return "File System";
  if (path === NETWORK || path === COMPUTER || path === RECENT)
    return virtualName(path);
  const name = baseName(path.endsWith("/") ? path.slice(0, -1) : path);
  return path.charAt(0) === "/" ? name : decodeURIComponent(name);
}

export function toggleBookmark(path: string): void {
  if (bookmarks.value.indexOf(path) < 0) return;
  const hidden = hiddenBookmarks.value;
  hiddenBookmarks.value =
    hidden.indexOf(path) < 0
      ? [...hidden, path]
      : hidden.filter((item) => item !== path);
  saveBookmarks();
}
function saveBookmarks(): void {
  const labels: Record<string, string> = {};
  for (let i = 0; i < bookmarks.value.length; i++) {
    const path = bookmarks.value[i];
    const label = bookmarkLabels.value[path];
    if (typeof label === "string" && label.length > 0) {
      labels[path] = label;
    }
  }
  bookmarkLabels.value = labels;
  const hidden = hiddenBookmarks.value.filter(
    (path) => bookmarks.value.indexOf(path) >= 0
  );
  hiddenBookmarks.value = hidden;
  const items = { items: bookmarks.value, labels: labels, hidden };
  writeData("explorer", "bookmarks", JSON.stringify(items));
}

// Tab replacements reuse the shared view fields.

type TabFields = {
  directory?: Directory;
  hiddenRows?: number;
  search?: Search;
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
  recursive?: boolean;
  searchQuery?: string;
};

function withFields(tab: Tab, fields: TabFields): Tab {
  return {
    id: tab.id,
    branches: tab.branches,
    remote: fields.cwd === undefined ? tab.remote : undefined,
    returnFolder:
      fields.cwd === undefined && !fields.searching ? tab.returnFolder : undefined,
    seenChanges: tab.seenChanges,
    search:
      fields.searching === false
        ? undefined
        : fields.search === undefined
          ? tab.search
          : fields.search,
    hiddenRows: fields.hiddenRows ?? tab.hiddenRows,
    directory: fields.directory === undefined ? tab.directory : fields.directory,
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
    zoomLevels: tab.zoomLevels,
    zoom: fields.zoom === undefined ? tab.zoom : fields.zoom,
    searching: fields.searching === undefined ? tab.searching : fields.searching,
    recursive: fields.recursive === undefined ? tab.recursive : fields.recursive,
    searchQuery: fields.searchQuery === undefined ? tab.searchQuery : fields.searchQuery
  };
}

// Listing ------------------------------------------------------------------

export function disposeTab(tab: Tab): void {
  closeBranches(tab);
  if (tab.search !== undefined && tab.search.cursor > 0) {
    filesystem({ action: "close", handle: tab.search.cursor });
    tab.search.cursor = 0;
  }
  if (tab.directory !== undefined) {
    closeDirectory(tab.directory);
  }
}

function selectionKey(entry: Entry): string {
  return entry.id === undefined ? (entry.path ?? entry.name) : entry.id;
}

function applyDirectory(tab: Tab, directory: Directory): Tab {
  if (!expandable.value || tab.viewMode !== "list") closeBranches(tab);
  const roots = directoryEntries(
    directory,
    tab.cwd === trashFolder,
    tab.sortMode,
    tab.sortReverse,
    tab.showHidden
  );
  const entries = expandedRows(tab, roots);
  const kept: Record<string, boolean> = {};
  const names: Record<string, boolean> = {};
  const relevant: Record<string, boolean> = {};
  const duplicates: Record<string, boolean> = {};
  const seen: Record<string, boolean> = {};
  for (let i = 0; i < tab.entries.length; i++) {
    const entry = tab.entries[i];
    if (!tab.selected[i] && i !== tab.anchor && i !== tab.focus) {
      continue;
    }
    const id = selectionKey(entry);
    relevant[id] = true;
    if (tab.selected[i]) {
      kept[id] = true;
      names[id + "/" + entryPath(tab, entry)] = true;
    }
  }
  // Only selected, focused and anchored identities can need disambiguation.
  // Indexing every path here makes large folders expensive to refresh.
  for (let i = 0; i < tab.entries.length; i++) {
    const id = selectionKey(tab.entries[i]);
    if (relevant[id]) {
      if (seen[id]) {
        duplicates[id] = true;
      }
      seen[id] = true;
    }
  }
  const present: Record<string, boolean> = {};
  for (let i = 0; i < entries.length; i++) {
    const id = selectionKey(entries[i]);
    if (relevant[id]) {
      if (present[id]) {
        duplicates[id] = true;
      }
      present[id] = true;
    }
  }
  const selected: boolean[] = [];
  let focusRow = Math.max(0, Math.min(tab.focus, entries.length - 1));
  let anchor = -1;
  for (let i = 0; i < entries.length; i++) {
    const id = selectionKey(entries[i]);
    selected.push(
      duplicates[id]
        ? names[id + "/" + entryPath(tab, entries[i])] === true
        : kept[id] === true
    );
    if (
      tab.focus >= 0 &&
      tab.focus < tab.entries.length &&
      id === selectionKey(tab.entries[tab.focus]) &&
      (!duplicates[id] ||
        entryPath(tab, tab.entries[tab.focus]) === entryPath(tab, entries[i]))
    ) {
      focusRow = i;
    }
    if (
      tab.anchor >= 0 &&
      tab.anchor < tab.entries.length &&
      id === selectionKey(tab.entries[tab.anchor]) &&
      (!duplicates[id] ||
        entryPath(tab, tab.entries[tab.anchor]) === entryPath(tab, entries[i]))
    ) {
      anchor = i;
    }
  }
  return withFields(tab, {
    directory: directory,
    hiddenRows: directory.entries.length - roots.length,
    entries: entries,
    selected: selected,
    focus: focusRow,
    anchor: anchor,
    searching: false
  });
}

const fileSupport = filesystem({ action: "capabilities" });

export const NETWORK = "network:///";
export const networkNames: Record<string, string> = {};
export const mountedParents: Record<string, string> = {};
export function visitMounted(
  uri: string,
  name: string,
  parent: string = NETWORK
): void {
  networkNames[uri] = name;
  mountedParents[uri] = parent;
  navigateTracked(uri);
}
export const networkRevision = signal(0);
export function isNetwork(path: string): boolean {
  return (
    path === NETWORK ||
    (path.indexOf("://") > 0 && typeof networkNames[path] === "string")
  );
}
export const COMPUTER = "computer:///";
export function virtualName(path: string): string {
  if (isNetwork(path)) return path === NETWORK ? "Network" : networkNames[path];
  if (path === COMPUTER) return "Computer";
  if (path === RECENT) return "Recent";
  return "";
}
export function breadcrumbPaths(cwd: string): string[] {
  const trail: string[] = [];
  if (mountedParents[cwd]) {
    let path = cwd;
    while (path && trail.indexOf(path) < 0) {
      trail.push(path);
      path = mountedParents[path];
    }
    return trail.reverse();
  }
  if (virtualName(cwd)) return trail;
  trail.push("/");
  let walked = "";
  for (const part of cwd.split("/"))
    if (part) {
      walked += "/" + part;
      trail.push(walked);
    }
  return trail;
}
function requireFolder(path: string): boolean {
  if (!virtualName(path)) return true;
  error.value = "Open a folder before performing this action";
  return false;
}
export const RECENT = "recent:///";
export function isRecent(): boolean {
  return currentTab().cwd === RECENT;
}

export function refreshTab(tab: Tab): Tab {
  if (tab.cwd === COMPUTER || isNetwork(tab.cwd)) {
    disposeTab(tab);
    refreshFailure = "";
    return {
      ...tab,
      directory: undefined,
      search: undefined,
      searching: false,
      entries: [],
      selected: [],
      anchor: -1,
      focus: 0
    };
  }
  if (tab.cwd === RECENT) {
    refreshFailure = "";
    return beginSearch(tab, "");
  }
  const directory = openDirectory(tab.cwd, {
    // The folder totals include hidden children. Only directoryEntries exposes
    // rows to the view and selection, applying the current visibility rules.
    hidden: true,
    sort:
      tab.sortMode === "type" || tab.sortMode === "modified" || tab.sortMode === "size"
        ? tab.sortMode
        : "name",
    reverse: tab.sortReverse,
    watch: fileSupport.ok && fileSupport.watch === true
  });
  refreshFailure = directory.error;
  if (directory.error !== "") {
    closeDirectory(directory);
    return tab;
  }
  if (
    tab.directory &&
    !tab.searching &&
    tab.directory.path === tab.cwd &&
    tab.branches?.length
  ) {
    closeDirectory(tab.directory);
    refreshBranches(tab, fileSupport.ok && fileSupport.watch === true);
  } else disposeTab(tab);
  // Keep a complete snapshot until the last page arrives. Otherwise a
  // selection outside the first page disappears on Reload or a sort change.
  if (directory.loading && !tab.searching && tab.entries.length > 0) {
    return withFields(tab, { directory: directory });
  }
  return applyDirectory(tab, directory);
}

function refreshAfterJob(tab: Tab): Tab {
  const next = withFields(tab, {});
  next.seenChanges = fileChanges;
  if (next.searching && !next.search?.remote) {
    return beginSearch(next, next.searchQuery);
  }
  const directory = next.directory;
  if (directory !== undefined && !directory.closed) {
    refreshBranches(next, fileSupport.ok && fileSupport.watch === true);
    refreshDirectory(directory);
    if (directory.error === "" && !directory.loading) {
      return applyDirectory(next, directory);
    }
  }
  return next;
}

export function tickTab(tab: Tab, time: number): Tab {
  if (tab.seenChanges !== fileChanges) {
    return refreshAfterJob(tab);
  }
  const directory = tab.directory;
  if (tab.searching) {
    return tab.search?.remote ? tab : tickSearch(tab);
  }
  const changed = tickBranches(tab, time);
  if (directory === undefined || (!tickDirectory(directory, time) && !changed)) {
    return tab;
  }
  if (directory.error !== "") {
    if (tab === currentTab()) {
      error.value = directory.error;
    }
    return tab;
  }
  return applyDirectory(tab, directory);
}

export function tickFilesystem(time: number): boolean {
  let changed = tickProperties();
  const failed = pollGuestApps();
  if (failed) {
    error.value = failed;
    changed = true;
  }
  if (second && !secondPaused.value) {
    advanceSecond();
    changed = true;
  }
  if (busy.value && !paused.value) {
    advanceOperation();
    changed = true;
  } else if (
    !busy.value &&
    queued.value.length &&
    !dialog.value.kind &&
    !editingLocation.value &&
    !menuIndex.value &&
    !context.value
  ) {
    const next = queued.value[0];
    removeQueued(0);
    beginTransfer(next.tasks, next.move);
    changed = true;
  }
  const list = tabs.value;
  let next: Tab[] = [];
  for (let i = 0; i < list.length; i++) {
    const tab = tickTab(list[i], time);
    if (tab !== list[i]) {
      if (next.length === 0) {
        next = list.map((item) => item);
      }
      next[i] = tab;
      if (i === active.value && !busy.value) {
        status.value = listingMessage(tab);
      }
    }
  }
  if (next.length > 0) {
    tabs.value = next;
    changed = true;
  }
  return changed;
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

export const statusOptions = [
  "Display name",
  "File type",
  "Size",
  "Size in bytes",
  "Last modified",
  "Hidden items",
  "Free space",
  "Folder path",
  "Image dimensions"
];
export const statusFields = signal([
  true,
  true,
  true,
  false,
  false,
  true,
  true,
  true,
  false
]);
export function toggleStatusField(index: number): void {
  if (index < 0 || index >= statusOptions.length) return;
  statusFields.value = statusFields.value.map((v, i) => (i === index ? !v : v));
  status.value = listingMessage(currentTab());
}
export function listingMessage(tab: Tab): string {
  // Mounted listings arrive separately and provide their own live summary.
  if (mountedParents[tab.cwd]) return "";
  if (tab.cwd === COMPUTER || isNetwork(tab.cwd)) return virtualName(tab.cwd);
  if (
    tab.entries.length === 0 &&
    tab.directory !== undefined &&
    tab.directory.loading
  ) {
    return "";
  }
  let scope = "";
  const search = tab.search;
  if (search !== undefined) {
    scope =
      tab.cwd === RECENT
        ? " in Recent"
        : search.head < search.pending.length
          ? " · Searching…"
          : " in search results";
    if (search.skipped > 0) {
      scope += " · " + search.skipped + " skipped · " + search.failure;
    }
  } else if (tab.directory !== undefined && tab.directory.error !== "") {
    scope = " · " + tab.directory.error;
  } else if (tab.directory !== undefined && tab.directory.watchError !== "") {
    scope = " · Watch failed · " + tab.directory.watchError;
  }
  const totals = listingTotals();
  let single: Entry | undefined;
  for (let i = 0; i < tab.selected.length; i++) {
    if (!tab.selected[i]) continue;
    single = tab.entries[i];
    countItem(totals, single.kind === "dir", single.kind === "file", single.size);
  }
  if (single) return describeItems(totals, true, scope, 0, single);
  const directory = tab.directory;
  if (!search && directory && !directory.loading) {
    for (const item of directory.entries)
      countItem(totals, item.kind === "directory", item.kind === "file", item.size);
  } else {
    for (const item of tab.entries)
      countItem(totals, item.kind === "dir", item.kind === "file", item.size);
  }
  const hidden =
    !search && !tab.showHidden && directory && !isTrashPath(tab.cwd)
      ? tab.hiddenRows || 0
      : 0;
  return describeItems(totals, false, scope, hidden);
}

export type ListingTotals = {
  count: number;
  folders: number;
  files: number;
  bytes: number;
  unknown: boolean;
};
export function listingTotals(): ListingTotals {
  return { count: 0, folders: 0, files: 0, bytes: 0, unknown: false };
}
export function countItem(
  totals: ListingTotals,
  folder: boolean,
  file: boolean,
  size?: number
): void {
  totals.count++;
  if (folder) totals.folders++;
  if (file) {
    totals.files++;
    if (size === undefined) totals.unknown = true;
    else totals.bytes += size;
  }
}
export function describeItems(
  totals: ListingTotals,
  selected: boolean,
  scope: string,
  hidden: number,
  single?: Entry
): string {
  const fields = statusFields.value;
  const { count, folders, files, bytes } = totals;
  const details: string[] = [];
  if (selected) details.push(count + " selected" + scope);
  if (selected && count === 1 && single) {
    if (fields[0]) details.push(single.name);
    if (fields[1]) details.push(entryType(single));
  } else {
    if (folders) details.push(folders + (folders === 1 ? " folder" : " folders"));
    if (files) details.push(files + (files === 1 ? " file" : " files"));
    const other = count - folders - files;
    if (other || !count) details.push(other + (other === 1 ? " item" : " items"));
    if (!selected) details[details.length - 1] += scope;
  }
  if (hidden && fields[5]) details.push(hidden + " hidden");
  if (files && !totals.unknown) {
    const size = formatSize(bytes);
    if (fields[2]) details.push(size);
    if (fields[3] && (!fields[2] || size !== byteCount(bytes)))
      details.push(byteCount(bytes));
  }
  if (count === 1 && single?.modified && fields[4])
    details.push(modifiedLabel(single.modified));
  return details.join(" · ");
}

export function reload(): void {
  if (isNetwork(currentTab().cwd)) networkRevision.value++;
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
        parts[count] = segment;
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
  if (virtualName(input)) return input;
  if (virtualName(base)) base = homeDirectory;
  if (input.length === 0) {
    return base;
  }
  if (input === "~" || input === "~/") {
    return homeDirectory;
  }
  if (input.charAt(0) === "~" && input.charAt(1) === "/") {
    return normalize(joinPath(homeDirectory, input.slice(2)));
  }
  if (input.charAt(0) === "/") {
    return normalize(input);
  }
  return normalize(base === "/" ? "/" + input : base + "/" + input);
}

function childOf(cwd: string, child: string | undefined): boolean {
  if (!child || child === cwd) return false;
  if (mountedParents[cwd]) return mountedParents[child] === cwd;
  return child.startsWith("/") && parentPath(child) === cwd;
}

function movedTab(tab: Tab, cwd: string, back: string[], forward: string[]): Tab {
  const moved = withFields(tab, {
    cwd: cwd,
    back: back,
    forward: forward,
    entries: [],
    selected: [],
    focus: 0,
    anchor: -1
  });
  const next = refreshTab(moved);
  if (refreshFailure !== "") return tab;
  // Like Thunar, prefer the next history entry when both neighbours are
  // immediate children. Wait for the restored view and all pages to arrive.
  const after = forward[forward.length - 1];
  const before = back[back.length - 1];
  if (childOf(cwd, after)) next.returnFolder = after;
  else if (childOf(cwd, before)) next.returnFolder = before;
  return next;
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

export function jumpHistory(previous: boolean, distance: number): void {
  const tab = currentTab();
  const source = previous ? tab.back : tab.forward;
  const index = source.length - distance;
  if (index < 0 || index >= source.length) return;
  const keep: string[] = [];
  for (let i = 0; i < index; i++) keep.push(source[i]);
  const other = (previous ? tab.forward : tab.back).map((path) => path);
  other.push(tab.cwd);
  for (let i = source.length - 1; i > index; i--) other.push(source[i]);
  const next = movedTab(
    tab,
    source[index],
    previous ? keep : other,
    previous ? other : keep
  );
  commit(next, listingMessage(next), "");
}
export function goBack(): void {
  jumpHistory(true, 1);
}
export function goForward(): void {
  jumpHistory(false, 1);
}

export function goUp(): void {
  if (isNetwork(currentTab().cwd) && currentTab().cwd !== NETWORK) {
    navigateTracked(mountedParents[currentTab().cwd] || NETWORK);
    return;
  }
  navigateTracked(
    virtualName(currentTab().cwd) ? homeDirectory : parentPath(currentTab().cwd)
  );
}

export function goHome(): void {
  navigateTracked(homeDirectory);
}

// Tabs -----------------------------------------------------------------------

const closedTabs = signal<Tab[]>([]);

export function rememberClosed(tab: Tab): void {
  // Save navigation state without retaining a watch, search cursor or listing.
  const saved = makeTab(tab.cwd);
  saved.back = tab.back;
  saved.forward = tab.forward;
  saved.showHidden = tab.showHidden;
  saved.sortMode = tab.sortMode;
  saved.sortReverse = tab.sortReverse;
  saved.viewMode = tab.viewMode;
  saved.zoom = tab.zoom;
  saved.zoomLevels = tab.zoomLevels;
  saved.recursive = tab.recursive;
  saved.searchQuery = tab.searching ? tab.searchQuery : "";
  const recent = [saved];
  for (let i = 0; i < Math.min(19, closedTabs.value.length); i++)
    recent.push(closedTabs.value[i]);
  closedTabs.value = recent;
}

export function canReopen(): boolean {
  return closedTabs.value.length > 0;
}

export function reopenTab(): void {
  const recent = closedTabs.value;
  if (!recent.length) return;
  const remaining: Tab[] = [];
  for (let i = 1; i < recent.length; i++) remaining.push(recent[i]);
  closedTabs.value = remaining;
  const saved = recent[0];
  const query = saved.searchQuery;
  const count = tabs.value.length;
  appendTab(refreshTab(saved));
  if (tabs.value.length > count && query !== "") runSearch(query, saved.recursive);
}

export function closeOtherTabs(): void {
  const keep = currentTab();
  const list = tabs.value;
  for (let i = 0; i < list.length; i++) {
    if (i !== active.value) {
      rememberClosed(list[i]);
      disposeTab(list[i]);
    }
  }
  active.value = 0;
  tabs.value = [keep];
  status.value = listingMessage(keep);
}

export function moveTab(delta: number): void {
  const from = active.value;
  const to = from + delta;
  if (to < 0 || to >= tabs.value.length) return;
  const list = tabs.value.map((tab) => tab);
  const step = to < from ? -1 : 1;
  for (let i = from; i !== to; i += step) list[i] = list[i + step];
  list[to] = currentTab();
  tabs.value = list;
  active.value = to;
}

export const focusOpenedTabs = signal(true);
export function openFolderTab(path: string): void {
  newTab(path, focusOpenedTabs.value);
}
export function prepareFolderTab(path?: string): Tab | undefined {
  const source = currentTab();
  const fresh = makeTab(path === undefined ? source.cwd : path);
  fresh.showHidden = source.showHidden;
  fresh.sortMode = source.sortMode;
  fresh.sortReverse = source.sortReverse;
  fresh.viewMode = source.viewMode;
  fresh.zoom = source.zoom;
  fresh.zoomLevels = source.zoomLevels;
  const opened = refreshTab(fresh);
  if (!refreshFailure) return opened;
  error.value = refreshFailure;
  refreshFailure = "";
  return undefined;
}

export function newTab(path?: string, foreground = true): void {
  const fresh = prepareFolderTab(path);
  if (fresh) appendTab(fresh, foreground);
}

function appendTab(fresh: Tab, foreground = true): void {
  if (refreshFailure !== "") {
    error.value = refreshFailure;
    refreshFailure = "";
    return;
  }
  const list = tabs.value.map((item) => item);
  list.push(fresh);
  tabs.value = list;
  if (!foreground) {
    error.value = "";
    return;
  }
  active.value = list.length - 1;
  status.value = listingMessage(fresh);
  error.value = "";
}

export function closeTab(index = active.value): void {
  const closing = tabs.value[index];
  if (!closing) return;
  if (tabs.value.length === 1) {
    quitWindow();
    return;
  }
  rememberClosed(closing);
  disposeTab(closing);
  const selected = active.value;
  const list = tabs.value.filter((_, i) => i !== index);
  active.value = selected > index ? selected - 1 : Math.min(selected, list.length - 1);
  tabs.value = list;
  if (selected === index) status.value = listingMessage(currentTab());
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
  const next = withFields(tab, { selected: selected, focus: focusRow, anchor: anchor });
  next.returnFolder = undefined;
  return next;
}

export function selectRemote(remote: RemoteSelection): void {
  commit({ ...currentTab(), remote, returnFolder: undefined }, "", "");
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

export function selectPattern(
  pattern: string,
  accents = false,
  sensitive = false
): void {
  const tab = currentTab();
  const selected: boolean[] = [];
  for (let i = 0; i < tab.selected.length; i++) {
    selected.push(false);
  }
  let count = 0;
  for (let i = 0; i < tab.entries.length; i++) {
    if (matchSelectionPattern(pattern, tab.entries[i].name, accents, sensitive)) {
      selected[i] = true;
      count++;
    }
  }
  // Keep keyboard commands on the pattern matches, even if the old focus was elsewhere.
  const focus = count && !selected[tab.focus] ? selected.indexOf(true) : tab.focus;
  const next = selectionTab(tab, selected, focus, focus);
  commit(next, "Select " + pattern + ": " + count + " items", "");
}

export function clickRow(index: number, ctrl: boolean, shift: boolean): void {
  const tab = currentTab();
  if (index < 0 || index >= tab.entries.length) {
    return;
  }
  // The anchor stays put while Shift moves either edge of the range. After
  // Escape or first focus, begin at the item that already has keyboard focus.
  const anchor = shift ? (tab.anchor >= 0 ? tab.anchor : tab.focus) : index;
  const from = Math.min(anchor, index);
  const to = Math.max(anchor, index);
  const selected: boolean[] = [];
  for (let i = 0; i < tab.entries.length; i++) {
    const inRange = i >= from && i <= to;
    if (ctrl && !shift) {
      selected.push(i === index ? !tab.selected[i] : tab.selected[i]);
    } else {
      selected.push(inRange || (ctrl && tab.selected[i]));
    }
  }
  const next = selectionTab(tab, selected, index, anchor);
  commit(next, listingMessage(next), "");
}

export function moveFocus(delta: number, extend: boolean, ctrl: boolean): void {
  const tab = currentTab();
  if (tab.entries.length === 0) {
    return;
  }
  const target = Math.max(0, Math.min(tab.entries.length - 1, tab.focus + delta));
  // Ctrl moves only the cursor, even with Shift. Details retains the old
  // range anchor while both grids start the next range at the new cursor.
  const details = tab.viewMode === "list";
  if (ctrl) {
    const next = selectionTab(tab, tab.selected, target, details ? tab.anchor : target);
    commit(next, listingMessage(next), "");
    return;
  }
  clickRow(target, ctrl, extend);
}

export function spaceToggle(): void {
  clickRow(currentTab().focus, true, false);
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

export const askScripts = signal(false);
export function activate(index: number): void {
  const tab = currentTab();
  if (index < 0 || index >= tab.entries.length) {
    return;
  }
  if (
    !restricted &&
    askScripts.value &&
    canRun(index) &&
    desktopCapabilities().handlers
  ) {
    const result = desktopHandlers({
      op: "handlers",
      path: entryPath(tab, tab.entries[index])
    });
    if (
      result.ok &&
      (result.mime === "application/x-shellscript" ||
        result.mime === "text/x-shellscript")
    ) {
      askRun(index);
      return;
    }
  }
  openItems(tab.selected[index] ? targets() : [tab.entries[index]], "");
}

function followLink(entry: Entry, path: string): Entry | undefined {
  const result = filesystem({ action: "linkTarget", path, expected: entry.revision });
  if (!result.ok || !result.entry || !result.path) {
    error.value = path + ": " + (result.ok ? "No link target" : result.message);
    return undefined;
  }
  const target = fileEntry(result.entry);
  target.path = result.path;
  return target;
}

export function openPath(path: string): void {
  const info = filesystem({ action: "stat", path });
  if (info.ok && info.entry && (info.entry.link || info.entry.kind === "file")) {
    const item = fileEntry(info.entry);
    item.path = path;
    openItems([item], "");
  } else navigateTracked(path);
}

export function openSelectedFolders(windows: boolean): void {
  const tab = currentTab();
  const paths: string[] = [];
  for (const entry of targets()) {
    const path = entryPath(tab, entry);
    const item = entry.link ? followLink(entry, path) : entry;
    if (!item) return;
    if (item.kind === "dir") paths.push(entryPath(tab, item));
  }
  openFolderBatch(paths, windows);
}

export function canOpenWindow(path: string): boolean {
  const caps = desktopCapabilities();
  if (!caps.newWindow || !path) return false;
  if (path === "trash:///" || isTrashPath(path)) return caps.devices;
  if (path.charAt(0) === "/") return true;
  if (path === RECENT) return caps.recent;
  if (path === COMPUTER) return caps.devices;
  return caps.network && (path === NETWORK || serverAddress(path));
}
export function launchFolderWindow(path: string) {
  if (isTrashPath(path)) return desktopRequest({ op: "newWindow", uri: "trash:///" });
  return path.charAt(0) === "/"
    ? desktopRequest({ op: "newWindow", path })
    : desktopRequest({ op: "newWindow", uri: path });
}

export function openFolderBatch(
  paths: string[],
  windows: boolean,
  confirmed = false
): void {
  if (!paths.length) {
    error.value = "Select folders to open";
    return;
  }
  if (windows && paths.some((path) => !canOpenWindow(path))) {
    error.value = "These folders cannot be opened in independent windows";
    return;
  }
  const request = makeDialog("openMany");
  request.names = paths;
  request.folderTarget = windows ? "window" : "tab";
  if (!confirmed && paths.length > 5) {
    request.title = "Open " + paths.length + (windows ? " windows?" : " tabs?");
    request.text = "Each selected folder will open separately.";
    openDialog(request);
  } else launchItems(request);
}

function openItems(items: Entry[], handler: string): void {
  const tab = currentTab();
  if (!handler && items.length === 1 && isLauncher(items[0])) {
    askLauncher(items[0]);
    return;
  }
  const request = makeDialog("openMany");
  request.value = handler;
  // Snapshot all paths before changing tabs. Files go to their handlers first.
  const folders: string[] = [];
  for (let i = 0; i < items.length; i++) {
    let item = items[i];
    if (item.link) {
      const target = followLink(item, entryPath(tab, item));
      if (!target) return;
      item = target;
    }
    const path = entryPath(tab, item);
    if (!handler && item.kind === "dir") folders.push(path);
    else request.names.push(path);
  }
  request.index = request.names.length;
  for (let i = 0; i < folders.length; i++) request.names.push(folders[i]);
  offerOpen(request);
}

function offerOpen(request: Dialog): void {
  if (request.names.length > 5) {
    request.title = "Open " + request.names.length + " items?";
    request.text = "This may open several application windows or tabs.";
    dialog.value = request;
    return;
  }
  launchItems(request);
}

export function isLauncher(item: Entry): boolean {
  return (
    item.kind === "file" &&
    !item.link &&
    item.name.slice(-8) === ".desktop" &&
    !isTrash() &&
    desktopCapabilities().launchers
  );
}
export function editLauncher(index: number): void {
  const tab = currentTab();
  const item = tab.entries[index];
  if (!item || !isLauncher(item) || !desktopCapabilities().launcherEditor) return;
  editLauncherAt(entryPath(tab, item), item);
}
function editLauncherAt(path: string, item: Entry): void {
  const info = filesystem({ action: "stat", path });
  if (!info.ok) {
    error.value = info.message;
    return;
  }
  if (!item.revision || info.entry?.revision !== item.revision || info.entry.link) {
    error.value = "The launcher changed. Select it again.";
    return;
  }
  const result = desktopRequest({ op: "editLauncher", path });
  error.value = result.ok ? "" : result.message;
}
export function chooseLauncherRename(edit: boolean): void {
  const request = dialog.value;
  if (request.kind !== "launcherRename" || !request.renameItem) return;
  if (edit) {
    closeDialog();
    editLauncherAt(request.names[0], request.renameItem);
  } else {
    promptValue.value = request.value;
    openDialog({ ...request, kind: "rename" });
  }
}
// Set by a launcher that points to a server or a virtual folder.
export const linkedAddress = signal("");
function askLauncher(item: Entry): void {
  const path = entryPath(currentTab(), item);
  const review = inspectLauncher({ op: "inspectLauncher", path });
  if (!review.ok) {
    error.value = review.message;
    return;
  }
  // Folder links open here. Other addresses go to their desktop application.
  if (review.url) {
    const local = localFilePath(review.url);
    if (local) {
      openPath(local);
      return;
    }
    if (serverAddress(review.url) || virtualName(review.url)) {
      linkedAddress.value = review.url;
      return;
    }
  }
  if (review.trusted) {
    const result = desktopRequest({ op: "runLauncher", path, version: review.version });
    error.value = result.ok ? "" : result.message;
    return;
  }
  const request = makeDialog("execute");
  request.title = review.url ? "Open this link?" : "Run this desktop launcher?";
  request.launcherLink = !!review.url;
  request.text = path;
  request.note = review.command;
  request.value = review.version;
  dialog.value = request;
}
function executable(item: Entry): boolean {
  return (
    item.kind === "file" &&
    !item.link &&
    item.mode !== undefined &&
    (item.mode & 73) !== 0 &&
    !!item.revision &&
    toLower(item.name.slice(-8)) !== ".desktop"
  );
}

export function canRun(index: number): boolean {
  const tab = currentTab();
  return (
    index >= 0 &&
    index < tab.entries.length &&
    !busy.value &&
    !isTrash() &&
    selectionCount(tab.selected) <= 1 &&
    executable(tab.entries[index]) &&
    desktopCapabilities().actions
  );
}

export function askRun(index: number): void {
  if (!canRun(index)) return;
  const tab = currentTab();
  const item = tab.entries[index];
  const request = makeDialog("execute");
  request.title = "Run this program?";
  request.text = entryPath(tab, item);
  request.value = item.revision || "";
  dialog.value = request;
}

export function confirmRun(inTerminal: boolean = false, trust: boolean = false): void {
  const request = dialog.value;
  if (request.kind !== "execute") return;
  closeDialog();
  const path = request.text;
  if (request.note) {
    const result = desktopRequest({
      op: "runLauncher",
      path,
      version: request.value,
      trust
    });
    error.value = result.ok ? "" : result.message;
    return;
  }
  const info = filesystem({ action: "stat", path });
  if (
    !info.ok ||
    !info.entry ||
    info.entry.revision !== request.value ||
    !executable(fileEntry(info.entry))
  ) {
    reload();
    error.value = info.ok
      ? "The program changed. Select it again before running."
      : info.message;
    return;
  }
  const folder = parentPath(path);
  const argv = inTerminal
    ? ["terminal", "--working-directory", folder, "--hold", "--execute", path]
    : [path];
  const result = desktopRequest({ op: "action", path: folder, argv });
  error.value = result.ok ? "" : result.message;
}

export function confirmOpen(): void {
  const request = dialog.value;
  if (request.kind !== "openMany") return;
  closeDialog();
  launchItems(request);
}

function launchItems(request: Dialog): void {
  let failure = "";
  for (let i = 0; i < request.names.length; i++) {
    const path = request.names[i];
    if (i < request.index) {
      if (restricted) {
        if (!guestApps) failure = "Application handlers unavailable in this namespace";
        else if (!request.value && request.index === 1)
          chooseGuest([path], "automatic");
        else
          try {
            launchGuest(path, request.value);
          } catch {
            failure = "Cannot open in this namespace: " + path;
          }
        continue;
      }
      const result = request.value
        ? desktopRequest({ op: "open", path, handler: request.value })
        : desktopRequest({ op: "open", path });
      if (!result.ok && !failure) failure = path + ": " + result.message;
    } else if (request.folderTarget === "window") {
      const result = launchFolderWindow(path);
      if (!result.ok && !failure) failure = path + ": " + result.message;
    } else {
      if (!request.folderTarget && request.names.length === 1) navigateTracked(path);
      else openFolderTab(path);
      if (error.value && !failure) failure = error.value;
    }
  }
  error.value = failure;
}

function previewEntry(entry: Entry, path: string): void {
  const reply = filesystem({ action: "text", path: path, expected: entry.revision });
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
}

export const includePermissionContents = signal(false);
export const recursivePermissions = signal(false);
export const childMode = signal("644");
function digits(mode: number): string {
  return "" + ((mode >> 6) & 7) + ((mode >> 3) & 7) + (mode & 7);
}
export const groupChoices = signal<{ gid: number; name?: string }[]>([]);
export function editGroup(explicit?: Entry[]): void {
  const items = explicit || targets();
  if (!items.length || isTrash() || busy.value) {
    error.value = "Select files or folders outside Trash when transfers finish";
    return;
  }
  const result = filesystem({ action: "groups" });
  if (!result.ok || !result.groups || !result.groups.length) {
    error.value = "No local groups available";
    return;
  }
  const next = makeDialog("changeGroup");
  let initial = "";
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (
      item.link ||
      item.kind === "other" ||
      item.gid === undefined ||
      !item.revision
    ) {
      error.value = "Cannot change group for " + item.name;
      return;
    }
    const label = item.group || "" + item.gid;
    if (i === 0) initial = label;
    else if (initial !== label) initial = "";
    next.names.push(entryPath(currentTab(), item));
    next.lines.push(item.revision);
  }
  next.text = items.length === 1 ? next.names[0] : items.length + " selected items";
  groupChoices.value = result.groups;
  promptValue.value = initial;
  openDialog(next);
}
function changeGroup(current: Dialog, value: string): void {
  let gid = -1;
  for (const option of groupChoices.value) {
    if (option.name === value || "" + option.gid === value) {
      gid = option.gid;
      break;
    }
  }
  if (gid < 0 || busy.value) {
    dialog.value = {
      ...current,
      note: busy.value
        ? "Wait for file operations to finish"
        : "Choose a group from the list"
    };
    return;
  }
  const tasks: FileTask[] = [];
  for (let i = 0; i < current.names.length; i++)
    tasks.push({
      action: "chgrp",
      path: current.names[i],
      gid,
      expected: current.lines[i]
    });
  closeDialog();
  startOperation(tasks, "Change group");
}
export function editPermissions(explicit?: Entry[], remote?: NetworkLocation[]): void {
  const items = explicit || targets();
  if (!items.length || isTrash() || busy.value) {
    error.value = "Select files or folders outside Trash when transfers finish";
    return;
  }
  const next = makeDialog("permissions");
  next.remoteItems = remote;
  next.foldersOnly = true;
  next.filesOnly = true;
  const modes: number[] = [];
  next.modes = modes;
  let initial = "";
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (
      item.link ||
      item.kind === "other" ||
      item.mode === undefined ||
      !item.revision
    ) {
      error.value = "Permissions are unavailable for " + item.name;
      return;
    }
    if (item.kind !== "dir") next.foldersOnly = false;
    else next.filesOnly = false;
    modes.push(item.mode & 511);
    next.names.push(entryPath(currentTab(), item));
    next.lines.push(item.revision);
    if (i === 0) initial = digits(item.mode);
    else if (initial !== digits(item.mode)) initial = "";
  }
  next.text = items.length === 1 ? next.names[0] : items.length + " items";
  permissionAction.value = "";
  commonBits = 511;
  let any = 0;
  for (const mode of modes) {
    commonBits &= mode;
    any |= mode;
  }
  varyingBits = any ^ commonBits;
  resetPermissionChanges();
  recursivePermissions.value =
    next.foldersOnly && includePermissionContents.value && !varyingBits;
  // Require an explicit file mode before applying a saved recursive default.
  childMode.value = recursivePermissions.value ? "" : "644";
  promptValue.value = initial;
  openDialog(next);
}
export const permissionAction = signal("");
let commonBits = 0;
let varyingBits = 0;
const grantBits = signal(0);
const removeBits = signal(0);
export function resetPermissionChanges(): void {
  grantBits.value = 0;
  removeBits.value = 0;
}
export function mixedPermissions(): boolean {
  return (
    dialog.value.kind === "permissions" &&
    !!varyingBits &&
    !permissionAction.value &&
    !promptValue.value
  );
}
export function permissionMixed(bit: number): boolean {
  return (
    mixedPermissions() &&
    !!(varyingBits & bit) &&
    !((grantBits.value | removeBits.value) & bit)
  );
}
function patchedMode(mode: number): number {
  return (mode | grantBits.value) & ~removeBits.value;
}
const executeMask = 0o111;
function correctedMode(mode: number): number {
  if ((mode & executeMask) === ((mode >> 2) & executeMask)) return mode;
  return (mode & ~executeMask) | 0o500 | ((mode >> 2) & 0o011);
}
export function permissionShortcut(): string {
  const current = dialog.value;
  const modes = current.modes;
  if (!modes || !modes.length) return "";
  if (current.foldersOnly) {
    for (let i = 0; i < modes.length; i++)
      if (correctedMode(modes[i]) !== modes[i]) return "correct";
  }
  if (current.filesOnly) {
    for (let i = 0; i < modes.length; i++)
      if (!(modes[i] & executeMask)) return "allow";
    return "deny";
  }
  return "";
}
function adjustedMode(mode: number): number {
  if (permissionAction.value === "correct") return correctedMode(mode);
  if (permissionAction.value === "allow") return mode | executeMask;
  return mode & ~executeMask;
}
export function adjustPermissions(): void {
  const modes = dialog.value.modes;
  if (!modes) return;
  resetPermissionChanges();
  permissionAction.value = permissionAction.value ? "" : permissionShortcut();
  recursivePermissions.value = false;
  let common = "";
  for (let i = 0; i < modes.length; i++) {
    const value = digits(permissionAction.value ? adjustedMode(modes[i]) : modes[i]);
    if (!i) common = value;
    else if (value !== common) common = "";
  }
  promptValue.value = common;
}
export function permissionSet(bit: number): boolean {
  if (mixedPermissions()) return !!(patchedMode(commonBits) & bit);
  const value = permissionMode(promptValue.value);
  return value >= 0 && (value & bit) !== 0;
}
export function togglePermission(bit: number): void {
  if (mixedPermissions()) {
    recursivePermissions.value = false;
    // Cycle a varying permission through grant, remove and keep each original.
    if (permissionSet(bit)) {
      grantBits.value &= ~bit;
      removeBits.value |= bit;
    } else if (varyingBits & bit && removeBits.value & bit) {
      removeBits.value &= ~bit;
    } else {
      removeBits.value &= ~bit;
      grantBits.value |= bit;
    }
    return;
  }
  const value = permissionMode(promptValue.value);
  if (value >= 0) promptValue.value = digits(value ^ bit);
}

function permissionMode(value: string): number {
  if (value.length !== 3) return -1;
  let mode = 0;
  for (let i = 0; i < 3; i++) {
    const digit = value.charCodeAt(i) - 48;
    if (digit < 0 || digit > 7) return -1;
    mode = mode * 8 + digit;
  }
  return mode;
}

export function permissionPreview(): string {
  if (dialog.value.kind !== "permissions") return "";
  const mode = permissionMode(promptValue.value);
  if (mixedPermissions())
    return "Mixed permissions · A dash keeps each item’s original setting";
  if (mode < 0 && permissionAction.value) return "Keep each item’s other permissions";
  if (mode < 0) return "Enter three digits from 0 to 7";
  const bits = permissions(mode);
  return (
    "Owner " +
    bits.slice(0, 3) +
    " · Group " +
    bits.slice(3, 6) +
    " · Others " +
    bits.slice(6)
  );
}

type PermissionChange = {
  action: "chmod";
  path: string;
  expected: string;
  mode: number;
  fileMode?: number;
};
export function permissionChanges(
  current: Dialog,
  value: string
): PermissionChange[] | undefined {
  const mode = permissionMode(value);
  const patch = !value && mixedPermissions();
  const recursive =
    !patch &&
    !permissionAction.value &&
    current.foldersOnly &&
    recursivePermissions.value;
  const files = permissionMode(childMode.value);
  const modes = permissionAction.value || patch ? current.modes : undefined;
  if ((!modes && mode < 0) || (recursive && files < 0)) {
    dialog.value = { ...current, note: "Enter three digits from 0 to 7 for each mode" };
    return;
  }
  if (busy.value) {
    error.value = "Wait for the active operation to finish";
    return;
  }
  const tasks: PermissionChange[] = [];
  for (let i = 0; i < current.names.length; i++) {
    const target = modes
      ? patch
        ? patchedMode(modes[i])
        : adjustedMode(modes[i])
      : mode;
    if (modes && target === modes[i]) continue;
    const task: PermissionChange = {
      action: "chmod",
      path: current.names[i],
      expected: current.lines[i],
      mode: target
    };
    if (recursive) task.fileMode = files;
    tasks.push(task);
  }
  return tasks;
}

type Measurement = {
  owner: Dialog;
  folders: string[];
  head: number;
  cursor: number;
  files: number;
  bytes: number;
  allocated: number | undefined;
  skipped: number;
};
let measurement: Measurement | undefined;

function stopProperties(): void {
  if (measurement !== undefined && measurement.cursor > 0) {
    filesystem({ action: "close", handle: measurement.cursor });
  }
  measurement = undefined;
}

// Read one directory page per frame. Closing the dialog releases its cursor.
function tickProperties(): boolean {
  const scan = measurement;
  if (scan === undefined) return false;
  if (scan.owner !== dialog.value) {
    stopProperties();
    return false;
  }
  const path = scan.folders[scan.head];
  const page =
    scan.cursor > 0
      ? filesystem({ action: "next", handle: scan.cursor })
      : filesystem({ action: "list", path: path });
  if (!page.ok) {
    if (scan.cursor > 0) filesystem({ action: "close", handle: scan.cursor });
    scan.cursor = 0;
    scan.skipped++;
  } else {
    scan.cursor = page.cursor === undefined ? 0 : page.cursor;
    const items: FileEntry[] = page.entries === undefined ? [] : page.entries;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === "directory" && !item.link) {
        scan.folders.push(joinPath(path, item.name));
      } else {
        scan.files++;
        scan.bytes += item.size;
        scan.allocated = addAllocation(scan.allocated, item.allocatedSize);
      }
    }
  }
  if (scan.cursor === 0) scan.folders[scan.head++] = "";
  if (scan.head < scan.folders.length) return true;
  const lines = scan.owner.lines.map((line) => line);
  lines.push("Files and other items: " + scan.files);
  appendSizes(lines, scan.bytes, scan.allocated, scan.skipped > 0);
  if (scan.skipped > 0) lines.push("Folders skipped or incomplete: " + scan.skipped);
  measurement = undefined;
  dialog.value = { ...scan.owner, lines };
  return true;
}

function linkDestination(entry: Entry, path: string): string {
  const target = filesystem({ action: "linkTarget", path, expected: entry.revision });
  return target.ok ? (target.path ?? "") : target.message;
}

// Bound link reads to the visible page, even for Select All in large folders.
export const propertyPageSize = 6;
export function propertyPage(index: number): void {
  const current = dialog.value;
  const items = current.propertySelection;
  if (!items || index < 0 || index >= items.length) return;
  const names: string[] = [];
  for (let i = index; i < Math.min(index + propertyPageSize, items.length); i++) {
    const entry = items[i];
    const path = entry.path ?? "";
    const label = current.value === "mixed" ? path : entry.name;
    const target = !entry.link
      ? ""
      : current.remoteItems
        ? current.remoteItems[i].linkTarget
        : linkDestination(entry, path);
    names.push(target ? label + " → " + target : label);
  }
  const next = { ...current, index, names };
  if (measurement && measurement.owner === current) measurement.owner = next;
  dialog.value = next;
}

export function showSelectionProperties(
  selection: Entry[],
  details: string[],
  remoteItems?: NetworkLocation[]
): void {
  // A directory URI can end with a slash. Strip it only to compare parents.
  const parent = (item: Entry) => {
    const path = item.path ?? "";
    return parentPath(remoteItems && path.endsWith("/") ? path.slice(0, -1) : path);
  };
  const location = parent(selection[0]);
  const mixed = selection.some((item) => parent(item) !== location);
  const kind = (item: Entry) => (item.link ? "Symbolic link" : entryType(item));
  const first = kind(selection[0]);
  const next = makeDialog("info");
  next.title = selection.length + " selected items";
  next.lines = [
    "Location: " + (mixed ? "Multiple folders" : location + (remoteItems ? "/" : "")),
    "Type: " + (selection.some((item) => kind(item) !== first) ? "Mixed" : first),
    ...details
  ];
  next.propertySelection = selection;
  next.remoteItems = remoteItems;
  next.value = mixed ? "mixed" : "";
  dialog.value = next;
  propertyPage(0);
}

async function guestDetails(lines: string[], path: string): Promise<void> {
  try {
    const apps = await guestHandlers(path);
    const current = dialog.value;
    if (current.lines !== lines) return;
    const extra = ["MIME type: " + apps.mime];
    for (const app of apps.handlers)
      if (app.id === apps.defaultHandler) extra.push("Opens with: " + app.name);
    dialog.value = { ...current, lines: lines.concat(extra) };
  } catch {
    /* Properties remain usable when the registry is unavailable. */
  }
}

export function addApplicationDetails(
  lines: string[],
  location: DesktopLocation
): void {
  if (restricted) {
    if (guestApps && "path" in location) guestDetails(lines, location.path);
    return;
  }
  if (!desktopCapabilities().handlers) return;
  const apps = desktopHandlers({ op: "handlers", ...location });
  if (!apps.ok) return;
  // Desktop infers a remote type from the URI without opening the document.
  lines.push(("uri" in location ? "MIME type by name: " : "MIME type: ") + apps.mime);
  for (const app of apps.handlers) {
    if (app.id === apps.defaultHandler) {
      lines.push("Opens with: " + app.name);
      break;
    }
  }
}

export const propertyError = signal("");

// Keep the original path and revision even if a watch changes the selected row.
export function editPropertyName(entry: Entry, remote?: NetworkLocation): void {
  propertyError.value = "";
  promptValue.value = entry.name;
  dialog.value = {
    ...dialog.value,
    renameItem: entry,
    remoteItems: remote ? [remote] : undefined,
    textSelection: renameSelection(entry.name, entry.kind === "dir")
  };
  focus("explorer-property-name");
}

export function showProperties(explicit?: Entry[]): void {
  stopProperties();
  const tab = currentTab();
  const index = explicit ? 0 : firstSelected();
  let items = explicit || (index < 0 ? [] : targets());
  if (index < 0 && !virtualName(tab.cwd) && !isTrash()) {
    const info = filesystem({ action: "stat", path: tab.cwd });
    if (info.ok && info.entry && info.entry.kind === "directory") {
      const folder = fileEntry(info.entry);
      folder.name = baseName(tab.cwd);
      folder.path = tab.cwd;
      items = [folder];
    }
  }
  const folders: string[] = [];
  let files = 0;
  let bytes = 0;
  let allocated: number | undefined = 0;
  if (!items.length) {
    openInfo(
      "Folder properties",
      tab.searching
        ? ["Path: " + tab.cwd]
        : ["Path: " + tab.cwd, "Visible items: " + tab.entries.length]
    );
    if (virtualName(tab.cwd)) return;
    folders.push(tab.cwd);
  } else {
    const selectedFolders: Record<string, boolean> = {};
    for (const item of items) {
      if (item.kind === "dir" && !item.link)
        selectedFolders[entryPath(tab, item)] = true;
    }
    let selectedCount = 0;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === "dir" && !item.link) selectedCount++;
      // Expanded rows and search results can include descendants of a selected folder.
      const path = entryPath(tab, item);
      let parent = parentPath(path);
      while (parent !== "/" && !selectedFolders[parent]) parent = parentPath(parent);
      if (path !== "/" && selectedFolders[parent]) continue;
      if (item.kind === "dir" && !item.link) folders.push(path);
      else {
        files++;
        bytes += item.size;
        allocated = addAllocation(allocated, item.allocatedSize);
      }
    }
    if (items.length > 1) {
      const selection = items.map((item) => ({ ...item, path: entryPath(tab, item) }));
      const lines = ["Selected folders: " + selectedCount];
      if (folders.length === 0) {
        lines.push("Files and other items: " + files);
        appendSizes(lines, bytes, allocated);
      }
      showSelectionProperties(selection, lines);
    } else {
      const entry = items[0];
      const path = entryPath(tab, entry);
      const editable =
        index >= 0 &&
        entry.revision &&
        path !== "/" &&
        !isTrash() &&
        !isTrashPath(path) &&
        !isTrashPath(parentPath(path));
      const lines: string[] = [];
      if (!editable) lines.push("Name: " + entry.name);
      lines.push("Type: " + (entry.link ? "Symbolic link" : entryType(entry)));
      lines.push("Permissions: " + permissions(entry.mode));
      lines.push("Path: " + path);
      if (folders.length === 0) appendSizes(lines, bytes, allocated);
      if (entry.uid !== undefined && entry.gid !== undefined)
        lines.push(
          "Owner: " +
            (entry.owner ? entry.owner + " (" + entry.uid + ")" : entry.uid) +
            " · Group: " +
            (entry.group ? entry.group + " (" + entry.gid + ")" : entry.gid)
        );
      if (entry.links !== undefined) lines.push("Hard links: " + entry.links);
      if (entry.kind === "file" && !entry.link) addApplicationDetails(lines, { path });
      if (entry.created) lines.push("Created: " + modifiedLabel(entry.created));
      if (entry.modified) lines.push("Modified: " + modifiedLabel(entry.modified));
      if (entry.accessed) lines.push("Accessed: " + modifiedLabel(entry.accessed));
      if (entry.changed) lines.push("Changed: " + modifiedLabel(entry.changed));
      if (entry.link)
        lines.push("Link target: " + linkDestination(entry, entryPath(tab, entry)));
      if (entry.deleted) lines.push("Deleted: " + modifiedLabel(entry.deleted));
      if (entry.original !== undefined) lines.push("Original path: " + entry.original);
      if (index < 0 && !tab.searching)
        lines.push("Visible items: " + tab.entries.length);
      openInfo(index < 0 ? "Folder properties" : entry.name, lines);
      if (entry.kind === "dir" && !entry.link && !isTrash())
        dialog.value = { ...dialog.value, volumePath: path };
      if (editable) editPropertyName({ ...entry, path });
    }
  }
  if (
    !isTrash() &&
    items.length &&
    !items.some(
      (item) =>
        item.link ||
        item.kind === "other" ||
        !item.revision ||
        entryPath(tab, item) === "/" ||
        isTrashPath(entryPath(tab, item))
    )
  ) {
    dialog.value = {
      ...dialog.value,
      propertyItems:
        dialog.value.propertySelection ??
        items.map((item) => ({ ...item, path: entryPath(tab, item) }))
    };
  }
  if (folders.length > 0) {
    measurement = {
      owner: dialog.value,
      folders,
      head: 0,
      cursor: 0,
      files,
      bytes,
      allocated,
      skipped: 0
    };
  }
}

// View settings ------------------------------------------------------------------

export const expandable = signal(true);
export function iconSize(tab: Tab): number {
  return tab.viewMode === "icons"
    ? ZOOM_LEVELS[tab.zoom]
    : [12, 13, 14, 15, 16, 18, 20, 24, 28, 32, 40, 48, 56, 64, 72, 80, 96, 128][
        tab.zoom
      ];
}
export function canExpand(tab: Tab, entry: Entry): boolean {
  return (
    expandable.value &&
    tab.viewMode === "list" &&
    !tab.searching &&
    tab.directory !== undefined &&
    !virtualName(tab.cwd) &&
    tab.cwd !== trashFolder &&
    entry.kind === "dir" &&
    !entry.link
  );
}
export function toggleExpanded(index: number): void {
  const tab = currentTab();
  const entry = tab.entries[index];
  if (!entry || !tab.directory || !canExpand(tab, entry)) return;
  const path = entryPath(tab, entry);
  const branches = tab.branches ?? [];
  const next: Branch[] = [];
  for (let i = 0; i < branches.length; i++) {
    const branch = branches[i];
    if (branch.directory.path === path) closeDirectory(branch.directory);
    else next.push(branch);
  }
  if (!entry.expanded) {
    const directory = openDirectory(path, {
      hidden: tab.showHidden,
      watch: fileSupport.ok && fileSupport.watch === true
    });
    if (directory.error) {
      error.value = directory.error;
      closeDirectory(directory);
      return;
    }
    next.push({ directory, id: entry.id, hidden: tab.showHidden });
  }
  const changed = applyDirectory({ ...tab, branches: next }, tab.directory);
  commit(changed, listingMessage(changed), "");
}
export function modeIndex(mode: ViewMode): number {
  return mode === "icons" ? 0 : mode === "list" ? 1 : 2;
}
export function setViewMode(mode: ViewMode): void {
  const tab = currentTab();
  let next = withFields(tab, { viewMode: mode, zoom: tab.zoomLevels[modeIndex(mode)] });
  if (mode !== "list" && next.directory && next.branches?.length) {
    closeBranches(next);
    next = applyDirectory(next, next.directory);
  }
  commit(next, "View: " + mode, "");
}

export const sortOptions: { mode: SortMode; label: string }[] = [
  { mode: "name", label: "Name" },
  { mode: "size", label: "Size" },
  { mode: "type", label: "Type" },
  { mode: "modified", label: "Modified" },
  { mode: "created", label: "Created" },
  { mode: "accessed", label: "Accessed" },
  { mode: "changed", label: "Changed" },
  { mode: "extension", label: "Extension" },
  { mode: "location", label: "Location" },
  { mode: "deleted", label: "Deleted" },
  { mode: "original", label: "Original location" },
  { mode: "permissions", label: "Permissions" },
  { mode: "owner", label: "Owner" },
  { mode: "group", label: "Group" },
  { mode: "links", label: "Hard links" }
];
export function canSortBy(mode: SortMode): boolean {
  const tab = currentTab();
  if (mode === "location") return tab.searching || isRecent();
  if (mode === "deleted" || mode === "original") return isTrash();
  if (mode === "links") return !mountedParents[tab.cwd];
  return true;
}
export function sortCommand(id: string): void {
  const tab = currentTab();
  if (id === "ascending" || id === "descending" || id === "reverse") {
    setSortMode(
      tab.sortMode,
      id === "reverse" ? !tab.sortReverse : id === "descending"
    );
    return;
  }
  const option = sortOptions.find((item) => item.mode === id);
  if (option && canSortBy(option.mode)) setSortMode(option.mode, tab.sortReverse);
}

export function setSortMode(mode: SortMode, descending?: boolean): void {
  const tab = currentTab();
  const reversed =
    descending === undefined ? tab.sortMode === mode && !tab.sortReverse : descending;
  const changed = withFields(tab, { sortMode: mode, sortReverse: reversed });
  const next = tab.searching ? orderResults(changed) : refreshTab(changed);
  commit(next, "Sort: " + mode + (reversed ? " (reversed)" : ""), "");
}

export function toggleHidden(): void {
  const tab = currentTab();
  const changed = withFields(tab, { showHidden: !tab.showHidden });
  const next = tab.searching
    ? beginSearch(changed, tab.searchQuery)
    : refreshTab(changed);
  commit(next, (next.showHidden ? "Showing" : "Hiding") + " hidden files", "");
}

export function changeZoom(direction: number): void {
  const tab = currentTab();
  let level = direction === 0 ? DEFAULT_ZOOM : tab.zoom + direction;
  if (level < 0) {
    level = 0;
  }
  if (level >= ZOOM_LEVELS.length) {
    level = ZOOM_LEVELS.length - 1;
  }
  const next = withFields(tab, { zoom: level });
  next.zoomLevels = tab.zoomLevels.map((value, index) =>
    index === modeIndex(tab.viewMode) ? level : value
  );
  commit(next, "Icon size: " + iconSize(next), "");
}

// File operations ------------------------------------------------------------------

export const undoLabel = signal("");
export const redoLabel = signal("");
export const busy = signal(false);
export const verifyCopies = signal(false);
export const verifyServerCopies = signal(false);
export const secondPaused = signal(false);
export const secondProgress = signal("");
let primaryTasks: FileTask[] = [];
let second: { job: FileJob; tasks: FileTask[] } | undefined;

function overlaps(a: string, b: string): boolean {
  return a === b || a.startsWith(b + "/") || b.startsWith(a + "/");
}
// The namespace worker steps each job independently. Keep all replacements,
// merges, moves and overlapping trees on the serial conflict-resolution path.
function independentCopy(tasks: FileTask[]): boolean {
  if (
    copyMode.value === 0 ||
    !running ||
    second ||
    !primaryTasks.length ||
    primaryTasks.length * tasks.length > 4096
  )
    return false;
  const destinations: Record<string, boolean> = {};
  for (const task of tasks) {
    const to = task.destination;
    if (
      task.action !== "copy" ||
      !to ||
      task.replace ||
      destinations[to] ||
      overlaps(to, task.path)
    )
      return false;
    destinations[to] = true;
    for (const other of primaryTasks) {
      const target = other.destination;
      if (
        other.action !== "copy" ||
        !target ||
        other.replace ||
        overlaps(target, to) ||
        overlaps(target, task.path) ||
        overlaps(other.path, to)
      )
        return false;
    }
    if (filesystem({ action: "stat", path: to }).ok) return false;
  }
  return allowParallelCopy(primaryTasks, tasks);
}
function checkedTasks(tasks: FileTask[]): FileTask[] {
  const direct = directCopy(false);
  if (!verifyCopies.value && !direct) return tasks;
  return tasks.map((task) => {
    if (task.action !== "copy" && task.action !== "move") return task;
    const copy = { ...task };
    if (verifyCopies.value) copy.verify = true;
    if (direct && !task.replace) copy.direct = true;
    return copy;
  });
}
function advanceSecond(): void {
  if (!second) return;
  const job = second.job;
  if (job.status === "running") stepFileJob(job, 4);
  if (job.status === "running") {
    secondProgress.value = jobProgress(job, "Copy · " + second.tasks[0].path);
    return;
  }
  second = undefined;
  secondProgress.value = "";
  secondPaused.value = false;
  finishOperation(job, "Copy");
}
export function cancelSecond(): void {
  if (!second) return;
  cancelFileJob(second.job);
  advanceSecond();
}
export function pauseSecond(): void {
  if (second) secondPaused.value = !secondPaused.value;
}
export const confirmTrash = signal(false);
type Waiting = { tasks: FileTask[]; move: boolean; label: string };
export const queued = signal<Waiting[]>([]);
export const paused = signal(false);
export const progress = signal("");
export const operations = signal<string[]>([]);

export function removeQueued(index: number): void {
  const kept: Waiting[] = [];
  for (let i = 0; i < queued.value.length; i++)
    if (i !== index) kept.push(queued.value[i]);
  queued.value = kept;
}

export function togglePause(): void {
  if (!busy.value) return;
  paused.value = !paused.value;
}

export function showOperations(): void {
  dialog.value = makeDialog("operations");
}

// A single timeline keeps toolbar, menu and shortcut ordering independent of
// which folder or pane happens to be active when Undo is pressed.
type ServerReplay = (undoing: boolean) => boolean;
type HistoryItem = {
  action: string;
  count: number;
  local?: FileJob;
  server?: ServerReplay;
  downloads?: string[];
};
let undoStack: HistoryItem[] = [];
let redoStack: HistoryItem[] = [];
export const serverHistoryPending = signal(false);
let running: FileJob | undefined = undefined;
let reversing: HistoryItem | undefined;
let direction = "";
let description = "";
let confirmed: FileTask[] = [];

export const undoLimit = signal(64);
export function setUndoLimit(limit: number): void {
  if (limit !== 16 && limit !== 32 && limit !== 64 && limit !== 128) return;
  undoLimit.value = limit;
  if (undoStack.length > limit) undoStack = undoStack.slice(undoStack.length - limit);
  if (redoStack.length > limit) redoStack = redoStack.slice(redoStack.length - limit);
}
function historyWith(stack: HistoryItem[], job: HistoryItem): HistoryItem[] {
  const result: HistoryItem[] = [];
  for (let i = Math.max(0, stack.length - undoLimit.value + 1); i < stack.length; i++) {
    result.push(stack[i]);
  }
  result.push(job);
  return result;
}

function historyLabel(verb: string, stack: HistoryItem[]): string {
  if (!stack.length) return "";
  const item = stack[stack.length - 1];
  return verb + " " + item.action + " (" + item.count + (item.count === 1 ? " item)" : " items)");
}
function updateHistory(): void {
  undoLabel.value = historyLabel("Undo", undoStack);
  redoLabel.value = historyLabel("Redo", redoStack);
}
export function recordServerHistory(
  direction: "" | "undo" | "redo",
  item?: { action: string; count: number; server: ServerReplay; downloads: string[] }
): void {
  if (!direction) redoStack = [];
  if (item) {
    if (direction === "undo") redoStack = historyWith(redoStack, item);
    else undoStack = historyWith(undoStack, item);
  }
  updateHistory();
}

function jobProgress(job: FileJob, label: string): string {
  return (
    label +
    " · " +
    job.completed +
    " of " +
    job.total +
    " · " +
    formatSize(job.bytes) +
    (job.verifiedBytes ? " · Verified " + formatSize(job.verifiedBytes) : "")
  );
}
function advanceOperation(): void {
  const job = running;
  if (!job) return;
  if (job.status === "running") stepFileJob(job, second ? 4 : 8);
  if (job.status === "running") {
    progress.value = jobProgress(job, description);
    status.value = progress.value;
    return;
  }
  finishOperation(job, description);
  running = second?.job;
  primaryTasks = second ? second.tasks : [];
  busy.value = !!running;
  paused.value = secondPaused.value;
  progress.value = secondProgress.value;
  if (second) description = "Copy · " + second.tasks[0].path;
  second = undefined;
  secondProgress.value = "";
  secondPaused.value = false;
}
function finishOperation(job: FileJob, description: string): void {
  if (revealRestore) {
    revealRestore = false;
    const paths: string[] = [];
    for (let i = 0; i < job.results.length; i++) {
      const outcome = job.results[i];
      if (outcome.ok && outcome.destination && outcome.path !== outcome.destination)
        paths.push(outcome.destination);
    }
    revealPaths.value = paths;
  }
  if (reversing && !job.committed) {
    if (direction === "undo") undoStack = historyWith(undoStack, reversing);
    else redoStack = historyWith(redoStack, reversing);
  }
  if (job.inverse.length) {
    // A replacement or recursive operation can produce several inverse tasks
    // for one selected item. Keep the user-facing action across Undo and Redo.
    let count = 0;
    for (const result of job.results) if (result.committed) count++;
    const item = {
      local: job,
      action: reversing ? reversing.action : description.split(" · ")[0],
      count: reversing && job.status === "done" ? reversing.count : Math.max(1, count)
    };
    if (direction === "undo") redoStack = historyWith(redoStack, item);
    else undoStack = historyWith(undoStack, item);
  }
  reversing = undefined;
  if (direction === "" && job.committed > 0) {
    redoStack = [];
  }
  updateHistory();
  const errors: string[] = [];
  for (let i = 0; i < job.results.length; i++) {
    const result = job.results[i];
    if (result.message !== undefined && result.error !== "cancelled") {
      errors.push(result.path + " — " + result.message);
    }
  }
  if (job.committed > 0) {
    fileChanges++;
    const list = tabs.value.map((tab) => refreshAfterJob(tab));
    for (let i = 0; i < list.length; i++) {
      const directory = list[i].directory;
      if (directory !== undefined && !directory.closed && directory.error !== "") {
        errors.push(directory.error);
      }
    }
    tabs.value = list;
  }
  status.value =
    description +
    " · " +
    job.status +
    " · " +
    job.committed +
    (job.committed === 1 ? " item processed" : " items processed") +
    (job.verifiedBytes ? " · Verified " + formatSize(job.verifiedBytes) : "");
  error.value = errors.length > 0 ? errors[0] : "";
  const first = job.results[0];
  const record =
    status.value +
    (first
      ? " · " + first.path + (first.destination ? " → " + first.destination : "")
      : "") +
    (errors.length ? " · " + errors[0] : "");
  recordOperation(record);
  if (errors.length > 1 && !dialog.value.kind) {
    openInfo(description, errors);
  }
}

export function recordOperation(record: string): void {
  const log = [record];
  for (let i = 0; i < operations.value.length && log.length < HISTORY_LIMIT; i++)
    log.push(operations.value[i]);
  operations.value = log;
}

function startOperation(tasks: FileTask[], label: string): void {
  if (busy.value || tasks.length === 0) {
    return;
  }
  description = label;
  direction = "";
  error.value = "";
  primaryTasks = label === "Copy" ? tasks : [];
  running = startFileJob(checkedTasks(tasks));
  busy.value = true;
  advanceOperation();
}

export function cancelOperation(): void {
  if (running === undefined) {
    return;
  }
  cancelFileJob(running);
  advanceOperation();
}

function reverseLast(undoing: boolean, approved?: HistoryItem): void {
  const list = undoing ? undoStack : redoStack;
  if (busy.value || serverHistoryPending.value || list.length === 0) {
    return;
  }
  const item = list[list.length - 1];
  if (approved && item !== approved) return;
  if (!approved && item.downloads?.length) {
    const next = makeDialog("delete");
    next.title = "Delete downloaded copies?";
    next.names = item.downloads;
    next.confirmDownloads = () => reverseLast(undoing, item);
    openDialog(next);
    return;
  }
  const remaining: HistoryItem[] = [];
  for (let i = 0; i < list.length - 1; i++) {
    remaining.push(list[i]);
  }
  if (undoing) {
    undoStack = remaining;
  } else {
    redoStack = remaining;
  }
  if (item.server) {
    if (!item.server(undoing)) {
      if (undoing) undoStack = list;
      else redoStack = list;
    }
    updateHistory();
    return;
  }
  if (!item.local) return;
  direction = undoing ? "undo" : "redo";
  description = undoing ? "Undo" : "Redo";
  reversing = item;
  running = reverseFileJob(item.local);
  busy.value = true;
  advanceOperation();
}

export function undo(): void {
  reverseLast(true);
}

export function redo(): void {
  reverseLast(false);
}

export function targets(): Entry[] {
  const tab = currentTab();
  const entries: Entry[] = [];
  for (let i = 0; i < tab.entries.length; i++) {
    if (tab.selected[i]) {
      entries.push(tab.entries[i]);
    }
  }
  if (entries.length === 0 && tab.focus >= 0 && tab.focus < tab.entries.length) {
    entries.push(tab.entries[tab.focus]);
  }
  return entries;
}

export function validName(name: string): boolean {
  if (name === "" || name === "." || name === ".." || name.indexOf("/") >= 0) {
    error.value = "Enter one file or folder name";
    return false;
  }
  return true;
}

export function createFolder(name: string, parent = currentTab().cwd): void {
  if (validName(name)) {
    startOperation([{ action: "mkdir", path: joinPath(parent, name) }], "New folder");
  }
}

export function createFile(name: string): void {
  if (validName(name)) {
    startOperation(
      [{ action: "create", path: joinPath(currentTab().cwd, name) }],
      "New file"
    );
  }
}

// Keep the original paths and revisions while a watch refreshes the listing.
let renameSources: Entry[] = [];

export function renamePreview(): string[] {
  const lines: string[] = [];
  if (dialog.value.kind !== "rename" || renameSources.length < 2) return lines;
  lines.push("{n} name · {e} extension · {#} number");
  lines.push("{N} uppercase · {l} lowercase");
  for (let i = 0; i < Math.min(3, renameSources.length); i++) {
    const item = renameSources[i];
    lines.push(
      item.name +
        " → " +
        expandedName(promptValue.value, item.name, item.kind === "dir", i + 1)
    );
  }
  return lines;
}

function submitRename(pattern: string): string {
  const names: string[] = [];
  for (let i = 0; i < renameSources.length; i++) {
    const item = renameSources[i];
    names.push(
      renameSources.length === 1
        ? pattern
        : expandedName(pattern, item.name, item.kind === "dir", i + 1)
    );
  }
  return submitRenameNames(renameSources, dialog.value.names, names);
}

export function submitRenameNames(
  items: Entry[],
  paths: string[],
  names: string[]
): string {
  if (busy.value) return "Wait for the current file operation to finish";
  if (!items.length || items.length !== paths.length || items.length !== names.length)
    return "Select items to rename";
  const plan = planRenames(
    paths,
    names,
    (path) => filesystem({ action: "stat", path }).ok
  );
  if (plan.problem) return plan.problem;
  const tasks: FileTask[] = plan.steps.map(({ index, destination }) => ({
    action: "rename",
    path: paths[index],
    destination,
    expected: items[index].revision
  }));
  closeDialog();
  startOperation(tasks, "Rename");
  return "";
}

export function isTrashPath(path: string): boolean {
  return path === trashFolder;
}

export function isTrash(): boolean {
  return isTrashPath(currentTab().cwd);
}

export function resolveTrash(): string {
  const trash = filesystem({ action: "trashPath" });
  if (!trash.ok) {
    error.value = trash.message;
    return "";
  }
  if (!trash.path) return "";
  trashFolder = trash.path;
  return trashFolder;
}

export function showTrash(): void {
  const path = resolveTrash();
  if (path) navigateTracked(path);
}

// A focused row can remain after Unselect All. Destructive commands act only
// on explicit selections, even in Recent and in search results.
function selectedTasks(action: "trash" | "delete" | "purge"): FileTask[] {
  const tab = currentTab();
  const tasks: FileTask[] = [];
  for (let i = 0; i < tab.entries.length; i++) {
    if (tab.selected[i])
      tasks.push({
        action,
        path: entryPath(tab, tab.entries[i]),
        expected: tab.entries[i].revision
      });
  }
  return tasks;
}

export function removeFromRecent(): void {
  if (!isRecent() || busy.value) return;
  const tab = currentTab();
  if (tab.selected.indexOf(true) < 0) return;
  let failure = "";
  for (let i = 0; i < tab.entries.length; i++) {
    if (!tab.selected[i]) continue;
    const reply = desktopRequest({
      op: "forgetRecent",
      path: entryPath(tab, tab.entries[i])
    });
    if (!reply.ok) failure = reply.message;
  }
  fileChanges++;
  error.value = failure;
}

export function trashSelected(): void {
  if (isTrash()) {
    askDelete();
    return;
  }
  const tasks = selectedTasks("trash");
  if (!tasks.length) return;
  if (confirmTrash.value) confirmRemoval(tasks, "Move to Trash?");
  else startOperation(tasks, "Move to Trash");
}

export const revealPaths = signal<string[]>([]);
let revealRestore = false;
export function restoreSelected(show = false): void {
  if (!isTrash() || busy.value) return;
  const items = targets();
  if (!items.length) return;
  const tasks: FileTask[] = [];
  for (const item of items) {
    if (!item.original) {
      error.value = "Missing original location for " + item.name;
      return;
    }
    tasks.push({
      action: "restore",
      path: entryPath(currentTab(), item),
      expected: item.revision,
      destination: item.original
    });
  }
  beginTransfer(tasks, false, show);
}

export function restoreToFolder(): void {
  if (!isTrash() || busy.value) return;
  const items = targets();
  if (!items.length) return;
  const next = makeDialog("restoreTo");
  next.propertyItems = items;
  next.names = items.map((item) => entryPath(currentTab(), item));
  promptValue.value = homeDirectory;
  openDialog(next);
}
function submitRestoreTo(request: Dialog, value: string): void {
  const destination = resolvePath(homeDirectory, value);
  const folder = filesystem({ action: "stat", path: destination });
  if (
    !value ||
    destination.charAt(0) !== "/" ||
    !folder.ok ||
    folder.entry?.kind !== "directory" ||
    folder.entry.link ||
    isTrashPath(destination)
  ) {
    dialog.value = {
      ...request,
      note: "Choose an existing local folder outside Trash."
    };
    return;
  }
  const tasks: FileTask[] = [];
  const items = request.propertyItems || [];
  for (let i = 0; i < items.length; i++)
    tasks.push({
      action: "restore",
      path: request.names[i],
      destination: joinPath(destination, items[i].name),
      expected: items[i].revision
    });
  closeDialog();
  if (tasks.length) beginTransfer(tasks, false, true);
}

function confirmRemoval(tasks: FileTask[], title: string): void {
  if (tasks.length === 0 || busy.value) {
    return;
  }
  confirmed = tasks;
  const next = makeDialog("delete");
  next.toTrash = tasks[0].action === "trash";
  next.title = title;
  next.names = tasks.map((item) => item.path);
  openDialog(next);
}

// A drop can come from another application and need not match our selection.
export function confirmTrashDrop(paths: string[]): void {
  if (busy.value || dialog.value.kind) {
    error.value = "Finish the current operation before dropping items in Trash";
    return;
  }
  const trash = resolveTrash();
  if (!trash) return;
  const tasks: FileTask[] = [];
  for (const path of paths) {
    if (path === trash || path.startsWith(trash + "/") || !validName(baseName(path))) {
      error.value = "Choose items outside Trash";
      return;
    }
    const info = filesystem({ action: "stat", path });
    if (!info.ok || !info.entry?.revision) {
      error.value = info.ok ? "Cannot identify " + path : info.message;
      return;
    }
    tasks.push({ action: "trash", path, expected: info.entry.revision });
  }
  confirmRemoval(tasks, "Move to Trash?");
}

export function askDelete(): void {
  confirmRemoval(selectedTasks(isTrash() ? "purge" : "delete"), "Delete permanently?");
}

export function emptyTrash(): void {
  const trash = filesystem({ action: "trashPath" });
  if (!trash.ok) {
    error.value = trash.message;
    return;
  }
  if (trash.path === undefined) {
    return;
  }
  trashFolder = trash.path;
  const listing = listDir(trashFolder, true);
  if (!listing.ok) {
    error.value = listing.error;
    return;
  }
  const tasks: FileTask[] = [];
  for (let i = 0; i < listing.entries.length; i++) {
    const entry = listing.entries[i];
    tasks.push({
      action: "purge",
      path: joinPath(trashFolder, entry.name),
      expected: entry.revision
    });
  }
  if (tasks.length === 0) {
    status.value = "Trash is empty";
    return;
  }
  confirmRemoval(tasks, "Empty Trash?");
}

export function confirmDelete(names: string[]): void {
  const tasks = confirmed;
  confirmed = [];
  if (tasks.length !== names.length) {
    return;
  }
  for (let i = 0; i < tasks.length; i++) {
    if (tasks[i].path !== names[i]) {
      return;
    }
  }
  if (tasks.length)
    startOperation(
      tasks,
      tasks[0].action === "trash" ? "Move to Trash" : "Delete permanently"
    );
}

export function copySelection(cut: boolean, branch?: Entry): void {
  const tab = currentTab();
  const items = branch ? [branch] : targets();
  if (!items.length) {
    return;
  }
  const paths = items.map((item) => entryPath(tab, item));
  const result = writeFiles(paths, cut ? "cut" : "copy");
  if (!result.ok) {
    error.value = result.message;
    return;
  }
  clipboard.value = {
    mode: cut ? "cut" : "copy",
    cwd: branch ? parentPath(paths[0]) : tab.cwd,
    names: items.map((item) => item.name)
  };
  status.value = (cut ? "Cut " : "Copied ") + paths.length + " items";
  error.value = "";
}

// Resolve names before submitting the batch so Cancel leaves all files intact.
// The provider still enforces no-overwrite if a destination changes afterwards.
type Transfer = {
  tasks: FileTask[];
  ready: FileTask[];
  reserved: Record<string, boolean>;
  policy: string;
  mergeAll: boolean;
  reveal: boolean;
  parents: { tasks: FileTask[]; index: number; id: string }[];
  numbers: Record<string, number>;
  index: number;
  label: string;
};
let pendingTransfer: Transfer | undefined;

function prepareTransfer(tasks: FileTask[], move: boolean): void {
  if (dialog.value.kind || !tasks.length) return;
  if (!busy.value && !queued.value.length) {
    beginTransfer(tasks, move);
    return;
  }
  // Hold the source revision while the destination may still be changing.
  // Resolve conflicts only when this batch reaches the front of the queue.
  const saved: FileTask[] = [];
  for (let i = 0; i < tasks.length; i++) {
    const task = tasks[i];
    if (task.expected) saved.push(task);
    else {
      const source = filesystem({ action: "stat", path: task.path });
      if (!source.ok || !source.entry || !source.entry.revision) {
        error.value = source.ok ? "Cannot queue " + task.path : source.message;
        return;
      }
      saved.push({ ...task, expected: source.entry.revision });
    }
  }
  if (!queued.value.length && independentCopy(saved)) {
    second = { job: startFileJob(checkedTasks(saved)), tasks: saved };
    advanceSecond();
    return;
  }
  const waiting = queued.value.map((item) => item);
  const label = tasks[0].action === "link" ? "Create link" : move ? "Move" : "Copy";
  waiting.push({ tasks: saved, move, label });
  queued.value = waiting;
}

function beginTransfer(tasks: FileTask[], move: boolean, reveal = false): void {
  pendingTransfer = {
    tasks: tasks,
    ready: [],
    reserved: {},
    policy: "",
    mergeAll: false,
    reveal,
    parents: [],
    numbers: {},
    index: 0,
    label:
      tasks.length && tasks[0].action === "restore"
        ? "Restore"
        : tasks.length && tasks[0].action === "link"
          ? "Create link"
          : move
            ? "Move"
            : "Copy"
  };
  continueTransfer();
}

type CopyNames = {
  reserved: Record<string, boolean>;
  numbers: Record<string, number>;
};
function availableCopy(
  batch: CopyNames,
  path: string,
  link = false,
  directory = false
): string {
  const folder = parentPath(path);
  const name = baseName(path);
  let number = batch.numbers[path] || 1;
  // Remember the next suffix for repeated basenames in recursive selections.
  for (let attempt = 0; attempt < 256; attempt++) {
    const suffix = number === 1 ? "" : " " + number;
    const candidate = joinPath(
      folder,
      link
        ? "Link" + suffix + " to " + name
        : directory
          ? name + " copy" + suffix
          : duplicateName(name, number)
    );
    number++;
    if (
      !batch.reserved[candidate] &&
      !filesystem({ action: "stat", path: candidate }).ok
    ) {
      batch.numbers[path] = number;
      return candidate;
    }
  }
  return "";
}

export function applyConflicts(keep: boolean): void {
  if (!pendingTransfer || dialog.value.kind !== "conflict") return;
  if (dialog.value.merge) pendingTransfer.mergeAll = false;
  pendingTransfer.policy = keep ? "keep" : "skip";
  if (keep && dialog.value.value) {
    // Use the suggestion already reserved for the current prompt.
    pendingTransfer.tasks[pendingTransfer.index].destination = dialog.value.value;
  }
  continueTransfer();
}

export function replaceConflict(all: boolean): void {
  const batch = pendingTransfer;
  const prompt = dialog.value;
  if (!batch || prompt.kind !== "conflict" || !prompt.replacement) return;
  const task = batch.tasks[batch.index];
  task.replace = prompt.replacement;
  batch.reserved[prompt.text] = true;
  batch.ready.push(task);
  batch.policy = all ? "replace" : "";
  batch.index++;
  continueTransfer();
}

export function mergeConflict(all = false): void {
  const batch = pendingTransfer;
  const prompt = dialog.value;
  if (!batch || prompt.kind !== "conflict" || !prompt.merge) return;
  const problem = expandMerge(batch, prompt);
  if (problem) {
    dialog.value = { ...prompt, note: problem };
    return;
  }
  if (all) batch.mergeAll = true;
  continueTransfer();
}

function expandMerge(batch: Transfer, prompt: Dialog): string {
  const task = batch.tasks[batch.index];
  const source = filesystem({
    action: "stat",
    path: task.path,
    expected: task.expected || prompt.merge
  });
  const target = filesystem({
    action: "stat",
    path: prompt.text,
    expected: prompt.mergeTarget
  });
  if (
    !source.ok ||
    !source.entry ||
    source.entry.id !== prompt.merge ||
    source.entry.link ||
    source.entry.kind !== "directory"
  )
    return "Source folder changed. Restart the transfer.";
  if (
    !target.ok ||
    !target.entry ||
    target.entry.id !== prompt.mergeTarget ||
    target.entry.link ||
    target.entry.kind !== "directory"
  )
    return "Destination folder changed. Restart the transfer.";
  if (batch.parents.some((parent) => parent.id === source.entry?.id))
    return "This folder contains an ancestor of itself.";
  const listing = listDir(task.path, true);
  if (!listing.ok) return listing.error || "Could not list the source folder.";
  const expanded: FileTask[] = [];
  for (let i = 0; i < listing.entries.length; i++) {
    const item = listing.entries[i];
    expanded.push({
      action: task.action,
      path: joinPath(task.path, item.name),
      destination: joinPath(prompt.text, item.name),
      expected: item.revision
    });
  }
  if (task.action === "move")
    expanded.push({
      action: "trash",
      path: task.path,
      expected: prompt.merge,
      emptyOnly: true
    });
  // Resume siblings after the children, without copying the whole pending batch.
  batch.parents.push({
    tasks: batch.tasks,
    index: batch.index + 1,
    id: source.entry.id
  });
  batch.tasks = expanded;
  batch.index = 0;
  return "";
}

function conflictDetails(label: string, entry: FileEntry): string {
  const date = modifiedLabel(entry.modified);
  return label + " · " + formatSize(entry.size) + (date ? " · " + date : "");
}
function continueTransfer(): void {
  const batch = pendingTransfer;
  if (batch === undefined) return;
  while (batch.index < batch.tasks.length || batch.parents.length) {
    if (batch.index >= batch.tasks.length) {
      const parent = batch.parents.pop();
      if (!parent) break;
      batch.tasks = parent.tasks;
      batch.index = parent.index;
      continue;
    }
    const task = batch.tasks[batch.index];
    if (task.emptyOnly) {
      batch.ready.push(task);
      batch.index++;
      continue;
    }
    const destination = task.destination;
    if (destination === undefined) return;
    if (task.action === "move" && destination === task.path) {
      batch.index++;
      continue;
    }
    const existing = filesystem({ action: "stat", path: destination });
    if (batch.reserved[destination] || existing.ok) {
      if (batch.policy === "skip" && !batch.mergeAll) {
        batch.index++;
        continue;
      }

      const next = makeDialog("conflict");
      next.text = destination;
      if (
        !batch.reserved[destination] &&
        existing.ok &&
        existing.entry &&
        task.action !== "link" &&
        task.path !== destination &&
        destination.indexOf(task.path + "/") !== 0
      ) {
        const source = filesystem({
          action: "stat",
          path: task.path,
          expected: task.expected
        });
        const old = existing.entry;
        if (
          source.ok &&
          source.entry &&
          source.entry.id !== old.id &&
          !source.entry.link &&
          !old.link
        ) {
          if (
            old.kind === "directory" &&
            source.entry.kind === "directory" &&
            (task.action === "copy" ||
              (task.action === "move" && fileSupport.ok && fileSupport.trash))
          ) {
            next.merge = source.entry.id;
            next.mergeTarget = old.id;
            if (batch.mergeAll) {
              next.note = expandMerge(batch, next);
              if (!next.note) continue;
            }
          }
          if (
            old.kind === "file" &&
            source.entry.kind === "file" &&
            fileSupport.ok &&
            fileSupport.trash
          ) {
            task.expected = source.entry.revision;
            next.replacement = old.revision;
            next.lines = [
              conflictDetails("Existing", old),
              conflictDetails("Incoming", source.entry),
              "Replace moves the existing file to Trash."
            ];
            if (batch.policy === "replace") {
              task.replace = old.revision;
              batch.reserved[destination] = true;
              batch.ready.push(task);
              batch.index++;
              continue;
            }
          }
        }
      }
      const automatic = !next.merge || !batch.mergeAll;
      if (automatic && batch.policy === "skip") {
        batch.index++;
        continue;
      }
      const proposed = availableCopy(batch, destination);
      if (automatic && batch.policy === "keep" && proposed) {
        task.destination = proposed;
        continue;
      }
      if (!next.merge) batch.policy = "";
      next.index = batch.tasks.length - batch.index;
      for (const parent of batch.parents)
        next.index += parent.tasks.length - parent.index;
      next.value = proposed;
      promptValue.value = proposed ? baseName(proposed) : "";
      openDialog(next);
      return;
    }
    batch.reserved[destination] = true;
    batch.ready.push(task);
    batch.index++;
  }
  const missing: string[] = [];
  const seen: Record<string, boolean> = {};
  for (const task of batch.ready) {
    if (task.action !== "restore" || !task.destination) continue;
    let folder = parentPath(task.destination);
    const branch: string[] = [];
    while (folder !== "/" && !seen[folder]) {
      seen[folder] = true;
      const entry = filesystem({ action: "stat", path: folder });
      if (entry.ok || entry.error !== "not-found" || batch.reserved[folder]) break;
      branch.push(folder);
      folder = parentPath(folder);
    }
    for (let i = branch.length - 1; i >= 0; i--) missing.push(branch[i]);
  }
  if (missing.length) {
    const next = makeDialog("restoreParents");
    next.names = missing;
    next.title =
      missing.length === 1 ? "Recreate missing folder?" : "Recreate missing folders?";
    next.text = "These folders are needed to restore your selection.";
    openDialog(next);
    return;
  }
  submitTransfer(batch);
}

export function confirmRestoreParents(): void {
  const batch = pendingTransfer;
  if (!batch || dialog.value.kind !== "restoreParents") return;
  const parents: FileTask[] = [];
  for (const path of dialog.value.names)
    parents.push({ action: "mkdir", path, emptyOnly: true });
  batch.ready = [...parents, ...batch.ready];
  submitTransfer(batch);
}

function submitTransfer(batch: Transfer): void {
  closeDialog();
  if (batch.ready.length === 0) status.value = "No files transferred";
  else {
    revealRestore = batch.reveal;
    startOperation(batch.ready, batch.label);
  }
}

export function skipConflict(): void {
  if (pendingTransfer === undefined || dialog.value.kind !== "conflict") return;
  pendingTransfer.index++;
  continueTransfer();
}

export function pastePaths(
  paths: string[],
  cut: boolean,
  destination: string,
  link = false
): void {
  if (!requireFolder(destination)) return;
  const tasks: FileTask[] = [];
  for (let i = 0; i < paths.length; i++) {
    const path = paths[i];
    let name = baseName(path);
    const fromTrash = !!trashFolder && parentPath(path) === trashFolder;
    if (fromTrash) {
      const info = filesystem({ action: "trashInfo", path });
      if (!info.ok || !info.path) {
        error.value = "Missing original location for " + name;
        return;
      }
      name = baseName(info.path);
    }
    if (!validName(name)) {
      return;
    }
    tasks.push({
      action: link ? "link" : cut ? (fromTrash ? "restore" : "move") : "copy",
      path: path,
      destination: joinPath(destination, name)
    });
  }
  prepareTransfer(tasks, cut);
}

export function sendSelection(
  items: Entry[],
  paths: string[],
  destination: string,
  link: boolean
): void {
  if (items.length !== paths.length) return;
  const tasks: FileTask[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    tasks.push({
      action: link ? "link" : "copy",
      path: paths[i],
      destination: joinPath(destination, item.name),
      expected: item.revision
    });
  }
  prepareTransfer(tasks, false);
}

export function transferSelection(destination: string, move: boolean): void {
  if (!requireFolder(destination)) return;
  const items = targets();
  const tasks: FileTask[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    tasks.push({
      action: move ? (isTrash() ? "restore" : "move") : "copy",
      path: entryPath(currentTab(), item),
      destination: joinPath(destination, item.name),
      expected: item.revision
    });
  }
  prepareTransfer(tasks, move);
}

function duplicateOrLink(link: boolean): void {
  if (busy.value || isTrash()) return;
  const list = targets();
  const tasks: FileTask[] = [];
  const names: CopyNames = { reserved: {}, numbers: {} };
  for (const entry of list) {
    const path = entryPath(currentTab(), entry);
    const destination = availableCopy(names, path, link, entry.kind === "dir");
    if (!destination) {
      error.value = "Cannot find an unused name for " + entry.name;
      return;
    }
    names.reserved[destination] = true;
    tasks.push({
      action: link ? "link" : "copy",
      path,
      destination,
      expected: entry.revision
    });
  }
  startOperation(tasks, link ? "Create link" : "Duplicate");
}

export function duplicateSelection(): void {
  duplicateOrLink(false);
}

export function makeLink(): void {
  duplicateOrLink(true);
}

export const explainTemplates = signal(
  Number(readData("explorer", "explain-templates", "1")) === 1
);
export function toggleTemplateHelp(): void {
  explainTemplates.value = !explainTemplates.value;
  writeData("explorer", "explain-templates", explainTemplates.value ? "1" : "0");
}
export function visitTemplates(): void {
  if (!templateFolder) return;
  const folder = filesystem({ action: "stat", path: templateFolder });
  if (!folder.ok && folder.error !== "not-found") {
    error.value = folder.message;
    return;
  }
  if (folder.ok && folder.entry?.kind !== "directory") {
    error.value = templateFolder + " is not a folder";
    return;
  }
  if (folder.ok && !explainTemplates.value) {
    navigateTracked(templateFolder);
    return;
  }
  const next = makeDialog("aboutTemplates");
  next.title = folder.ok ? "Document templates" : "Create the Templates folder?";
  next.value = templateFolder;
  next.text = folder.ok ? "Open folder" : "Create folder";
  next.index = folder.ok ? 0 : 1;
  openDialog(next);
}
export function confirmTemplates(): void {
  const request = dialog.value;
  if (
    request.kind !== "aboutTemplates" ||
    request.value !== templateFolder ||
    !templateFolder
  )
    return;
  if (request.index && busy.value) return;
  closeDialog();
  if (request.index) {
    startOperation(
      [{ action: "mkdir", path: templateFolder }],
      "Create Templates folder"
    );
    if (busy.value || error.value) return;
  }
  navigateTracked(templateFolder);
}

export function chooseTemplate(): void {
  if (!mountedParents[currentTab().cwd] && !requireFolder(currentTab().cwd)) return;
  const path = templateFolder;
  if (!path) {
    openInfo("Document templates", [
      "The Templates folder is disabled in your desktop settings."
    ]);
    return;
  }
  browseTemplates(path, 0);
}
export const templatePageSize = signal(50);
function browseTemplates(path: string, offset: number): void {
  const listing = listDir(path, false);
  const next = makeDialog("templates");
  next.value = path;
  next.title = path === templateFolder ? "Choose a template" : baseName(path);
  const items = sortedEntries(
    listing.entries.filter(
      (item) => !item.link && (item.kind === "file" || item.kind === "dir")
    ),
    "name",
    false
  );
  if (path === templateFolder && (!listing.ok || !items.length)) {
    openInfo("Document templates", [
      "Add a file to " + path + " to use it as a template.",
      listing.error
    ]);
    return;
  }
  const size = templatePageSize.value;
  next.index = offset < items.length ? offset : 0;
  if (!listing.ok) next.text = listing.error;
  else if (!items.length) next.text = "This folder has no templates.";
  if (next.index + size < items.length) next.note = "more";
  for (let i = next.index; i < Math.min(items.length, next.index + size); i++) {
    const item = items[i];
    next.names.push(item.name + (item.kind === "dir" ? "/" : ""));
    next.lines.push(item.revision || "");
  }
  dialog.value = next;
}
export function templatePage(direction: number): void {
  const menu = dialog.value;
  if (menu.kind !== "templates") return;
  if (direction === 0) {
    if (menu.value !== templateFolder) browseTemplates(parentPath(menu.value), 0);
    return;
  }
  browseTemplates(
    menu.value,
    Math.max(0, menu.index + direction * templatePageSize.value)
  );
}
export function nameDocument(index: number): void {
  const templates = dialog.value;
  if (templates.kind !== "templates" || templates.names[index] === undefined) return;
  const name = templates.names[index];
  if (name.endsWith("/")) {
    browseTemplates(joinPath(templates.value, name.slice(0, -1)), 0);
    return;
  }
  const next = makeDialog("document");
  next.value = joinPath(templates.value, name);
  next.text = templates.lines[index];
  promptValue.value = templates.names[index];
  openDialog(next);
}

export function canChooseApplication(): boolean {
  return restricted ? guestApps : desktopCapabilities().choose;
}

async function chooseGuest(
  paths: string[],
  mode: "automatic" | "default" | "open"
): Promise<void> {
  const previous = dialog.value;
  try {
    const apps = await guestHandlers(paths[0]);
    if (mode === "automatic" && apps.defaultHandler) {
      launchGuest(paths[0], "");
      return;
    }
    if (dialog.value !== previous) return;
    if (!apps.handlers.length) {
      error.value = "No installed guest application for " + apps.mime;
      return;
    }
    const next = makeDialog("guestChooser");
    next.title = mode === "default" ? "Set default application" : "Open with";
    next.text = baseName(paths[0]) + " · " + apps.mime;
    next.names = paths;
    next.applications = apps.handlers;
    next.chooseDefault = mode === "default";
    next.value = apps.defaultHandler;
    openDialog(next);
  } catch {
    error.value = "Cannot open with guest applications: " + paths[0];
  }
}

export function selectGuestApplication(app: DesktopHandler): void {
  const current = dialog.value;
  if (current.kind !== "guestChooser") return;
  closeDialog();
  if (current.chooseDefault) askDefault(current.names[0], app);
  else {
    const next = makeDialog("openMany");
    next.names = current.names;
    next.index = next.names.length;
    next.value = app.id;
    offerOpen(next);
  }
}

function askDefault(path: string, app: DesktopHandler): void {
  const next = makeDialog("defaultApp");
  next.title = "Always open files of this type with " + app.name + "?";
  next.text = path;
  next.value = app.id;
  dialog.value = next;
}

export function openWith(changeDefault: boolean = false, explicit?: Entry): void {
  const entry = explicit || selectedEntry();
  if (entry === undefined) {
    return;
  }
  const item = entry.link ? followLink(entry, entryPath(currentTab(), entry)) : entry;
  if (!item) return;
  const path = entryPath(currentTab(), item);
  if (restricted) {
    const paths: string[] = [];
    for (const target of changeDefault ? [item] : targets()) {
      const original = entryPath(currentTab(), target);
      const file = target.link ? followLink(target, original) : target;
      if (!file) return;
      paths.push(entryPath(currentTab(), file));
    }
    chooseGuest(paths, changeDefault ? "default" : "open");
    return;
  }
  const choice = chooseHandler({ op: "choose", path, offerDefault: !changeDefault });
  if (!choice.ok) {
    if (choice.error !== "cancelled") {
      error.value = choice.message;
    }
    return;
  }
  if (changeDefault) askDefault(path, choice.handler);
  else openItems(targets(), choice.handler.id);
}

async function setGuestDefault(path: string, id: string): Promise<void> {
  try {
    if (await saveGuestDefault(path, id)) {
      error.value = "";
      status.value = "Default application changed";
      return;
    }
  } catch {
    /* Report failed validation and child errors together. */
  }
  error.value = "Cannot save guest default for " + path;
}

export function confirmDefault(): void {
  const current = dialog.value;
  if (current.kind !== "defaultApp") return;
  closeDialog();
  if (restricted) {
    setGuestDefault(current.text, current.value);
    return;
  }
  const result = current.remoteItems?.length
    ? desktopRequest({
        op: "setDefault",
        uri: current.remoteItems[0].uri,
        handler: current.value
      })
    : desktopRequest({ op: "setDefault", path: current.text, handler: current.value });
  error.value = result.ok ? "" : result.message;
  if (result.ok) status.value = "Default application changed";
}

export function openTerminalHere(index: number = firstSelected()): void {
  const tab = currentTab();
  const entry = index >= 0 ? tab.entries[index] : undefined;
  const path =
    entry !== undefined && entry.kind === "dir" ? entryPath(tab, entry) : tab.cwd;
  openTerminalAt(path);
}
function openTerminalAt(path: string): void {
  if (!requireFolder(path)) return;
  const result = desktopRequest({ op: "terminal", path });
  error.value = result.ok ? "" : result.message;
}

export function duplicateName(name: string, number = 1): string {
  const suffix = number === 1 ? " copy" : " copy " + number;
  const cut = lastOf(name, ".");
  if (cut <= 0) {
    return name + suffix;
  }
  return name.slice(0, cut) + suffix + name.slice(cut);
}

// Search ---------------------------------------------------------------------

function beginSearch(tab: Tab, query: string): Tab {
  disposeTab(tab);
  let pending = [tab.cwd];
  let failure = "";
  if (tab.cwd === RECENT) {
    const result = recentFiles({ op: "recent" });
    pending = result.ok ? result.paths : [];
    if (!result.ok) failure = result.message;
  }
  return withFields(tab, {
    entries: [],
    selected: [],
    focus: 0,
    anchor: -1,
    searching: true,
    searchQuery: query,
    search: {
      accents: matchAccents.value,
      sensitive: matchCase.value,
      query: searchKey(query, matchAccents.value, matchCase.value),
      remote: mountedParents[tab.cwd]
        ? {
            locations: [],
            message: "",
            parents: {},
            names: {},
            revision: networkRevision.value
          }
        : undefined,
      pending,
      head: 0,
      cursor: 0,
      skipped: failure ? 1 : 0,
      failure
    }
  });
}

// Recursive results may have identical basenames. Keep focus and selection by path.
export function orderResults(tab: Tab): Tab {
  if (tab.directory && tab.branches?.length) return applyDirectory(tab, tab.directory);
  const entries = sortedEntries(tab.entries, tab.sortMode, tab.sortReverse);
  const selected: boolean[] = [];
  const marked: Record<string, boolean> = {};
  for (let i = 0; i < tab.entries.length; i++) {
    if (tab.selected[i]) marked[entryPath(tab, tab.entries[i])] = true;
  }
  let row = 0;
  let anchor = -1;
  for (let i = 0; i < entries.length; i++) {
    selected.push(marked[entryPath(tab, entries[i])] === true);
    if (entries[i] === tab.entries[tab.focus]) row = i;
    if (entries[i] === tab.entries[tab.anchor]) anchor = i;
  }
  return withFields(tab, {
    entries: entries,
    selected: selected,
    focus: row,
    anchor: anchor
  });
}

// A frame consumes at most one provider page. Navigation owns cursor disposal.
function tickSearch(tab: Tab): Tab {
  const search = tab.search;
  if (search === undefined || search.head >= search.pending.length) {
    return tab;
  }
  if (tab.cwd === RECENT) {
    const entries = tab.entries;
    const selected = tab.selected;
    const limit = Math.min(search.head + 12, search.pending.length);

    while (search.head < limit) {
      const path = search.pending[search.head++];
      const name = baseName(path);

      if (
        search.query &&
        !searchMatches(search.query, name, search.accents, search.sensitive)
      )
        continue;
      const result = filesystem({ action: "stat", path });
      if (!result.ok || !result.entry) continue;
      if (
        !tab.showHidden &&
        isHidden(name, result.entry.kind === "file", hiddenNames(parentPath(path)))
      )
        continue;
      const entry = fileEntry(result.entry);
      entry.path = path;
      entry.name = name;
      entries.push(entry);
      selected.push(false);
    }
    return withFields(tab, { entries, selected });
  }
  const at = search.pending[search.head];
  const page =
    search.cursor > 0
      ? filesystem({ action: "next", handle: search.cursor })
      : filesystem({ action: "list", path: at });
  if (!page.ok) {
    disposeTab(tab);
    search.skipped++;
    search.failure = page.message;
    search.pending[search.head++] = "";
    return search.head >= search.pending.length
      ? orderResults(tab)
      : withFields(tab, {});
  }
  search.cursor = page.cursor === undefined ? 0 : page.cursor;
  const items: FileEntry[] = page.entries === undefined ? [] : page.entries;
  // These arrays belong to this search. Append in place and publish a fresh tab
  // so scanning another page doesn't copy every previous result.

  const names = tab.showHidden ? undefined : hiddenNames(at);
  const results = tab.entries;
  const selected = tab.selected;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (names && isHidden(item.name, item.kind === "file", names)) {
      continue;
    }
    const path = joinPath(at, item.name);
    if (tab.recursive && item.kind === "directory" && !item.link)
      search.pending.push(path);
    if (searchMatches(search.query, item.name, search.accents, search.sensitive)) {
      const entry = fileEntry(item);
      entry.path = path;
      results.push(entry);
      selected.push(false);
    }
  }
  if (search.cursor === 0 && search.head < search.pending.length) {
    search.pending[search.head++] = "";
  }
  const next = withFields(tab, { entries: results, selected: selected });
  return search.head >= search.pending.length ? orderResults(next) : next;
}

export function runSearch(query: string, recursive = searchSubfolders()): void {
  const searched = beginSearch(withFields(currentTab(), { recursive }), query);
  if (searched.search?.remote) searched.remote = undefined;
  commit(searched, listingMessage(searched), "");
}

// Bookmarks -------------------------------------------------------------------

export function canImportBookmarks(): boolean {
  return env("ZX_NAMESPACE_ROOT") === "/";
}

export function importBookmarks(): void {
  if (!canImportBookmarks()) return;
  const path = joinPath(configDirectory(), "gtk-3.0/bookmarks");
  const result = filesystem({ action: "text", path });
  if (!result.ok) {
    error.value = path + ": " + result.message;
    return;
  }
  const items = gtkBookmarks(result.text || "");
  const folders: string[] = [];
  for (let i = 0; i < items.length; i++) {
    const address = items[i].path;
    const folder = address.charAt(0) === "/" ? normalize(address) : address;
    if (bookmarks.value.indexOf(folder) >= 0 || folders.indexOf(folder) >= 0) continue;
    folders.push(folder);
    if (items[i].label) bookmarkLabels.value[folder] = items[i].label;
  }
  error.value = "";
  addFolderBookmarks(folders);
}

export function addBookmarks(): void {
  const tab = currentTab();
  const folders: string[] = [];
  if (selectionCount(tab.selected) === 0) folders.push(tab.cwd);
  for (let i = 0; i < tab.entries.length; i++) {
    const entry = tab.entries[i];
    if (tab.selected[i] && entry.kind === "dir") folders.push(entryPath(tab, entry));
  }
  addFolderBookmarks(folders);
}

export function addFolderBookmarks(folders: string[]): void {
  const marks = bookmarks.value.map((item) => item);
  let added = 0;
  for (let i = 0; i < folders.length; i++) {
    if (!bookmarkAddress(folders[i])) {
      error.value = "This address cannot be saved as a bookmark";
      continue;
    }
    if (marks.indexOf(folders[i]) < 0) {
      marks.push(folders[i]);
      added++;
    }
  }
  bookmarks.value = marks;
  saveBookmarks();
  status.value = "Added " + added + " bookmarks";
}

export function removeBookmark(index: number): void {
  if (index < 0 || index >= bookmarks.value.length) {
    return;
  }
  forgetBookmarkShortcut(bookmarks.value[index]);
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
  const mark = marks[index];
  marks.splice(index, 1);
  marks.splice(target, 0, mark);
  bookmarks.value = marks;
  saveBookmarks();
}

export function renameBookmark(index: number, value: string): void {
  if (index < 0 || index >= bookmarks.value.length) {
    return;
  }
  bookmarkLabels.value[bookmarks.value[index]] = value;
  saveBookmarks();
  status.value = "Renamed bookmark";
}

// Dialog helpers ---------------------------------------------------------------

const INPUT_DIALOGS =
  "location restoreTo folder file document permissions rename conflict search pattern bookmarkRename remoteName changeGroup";

export function openDialog(next: Dialog): void {
  dialog.value = next;
  if (INPUT_DIALOGS.indexOf(next.kind) >= 0) {
    focus("explorer-dialog-input");
  }
}

export function closeDialog(): void {
  pendingTransfer = undefined;
  stopProperties();
  dialog.value = makeDialog("");
}

export function insideTrash(path: string): boolean {
  return !!trashFolder && (path === trashFolder || path.startsWith(trashFolder + "/"));
}

// A watch can reorder the tree while a menu is open. Keep the original target.
export function openTreeMenu(x: number, y: number, path: string): void {
  const branch = inspectFolder(path);
  if (branch) context.value = { x, y, index: -1, scope: "tree", branch };
}

export function inspectFolder(path: string): Entry | undefined {
  if (fileSupport.ok && fileSupport.trash && !trashFolder) resolveTrash();
  const info = filesystem({ action: "stat", path });
  if (!info.ok || info.entry?.kind !== "directory" || info.entry.link) {
    error.value = info.ok ? "Folder no longer available: " + path : info.message;
    return undefined;
  }
  return { ...fileEntry(info.entry), name: baseName(path), path };
}

export function sidebarFolderAction(id: string, branch: Entry): void {
  const path = branch.path;
  if (!path) return;
  if (id === "open") navigateTracked(path);
  else if (id === "new") openFolderTab(path);
  else if (id === "window") openFolderBatch([path], true);
  else if (id === "bookmark") addFolderBookmarks([path]);
  else if (id === "properties") showProperties([branch]);
  else if (id === "terminal") openTerminalAt(path);
  else if (id === "folder") openPrompt("folder", "New Folder", branch);
  else if (path !== "/" && !insideTrash(path)) {
    if (id === "cut" || id === "copy") copySelection(id === "cut", branch);
    else if (id === "rename") openPrompt("rename", branch.name, branch);
    else if (id === "trash" && branch.revision)
      confirmRemoval(
        [{ action: "trash", path, expected: branch.revision }],
        "Move to Trash?"
      );
  }
}

export function openContextMenu(
  x: number,
  y: number,
  index: number,
  scope: ContextScope = "files",
  remoteDocument?: NetworkLocation
): void {
  const menu: MenuState = { x, y, index, scope };
  const tab = currentTab();
  const item = tab.entries[index];
  if (
    (remoteDocument?.file ||
      (scope === "files" &&
        item &&
        item.kind === "file" &&
        !item.link &&
        !isTrash() &&
        !isLauncher(item) &&
        targets().length === 1)) &&
    !restricted &&
    desktopCapabilities().handlers
  ) {
    const path = remoteDocument ? remoteDocument.uri : entryPath(tab, item);
    const apps = remoteDocument
      ? desktopHandlers({ op: "handlers", uri: path })
      : desktopHandlers({ op: "handlers", path });
    if (apps.ok) {
      const alternatives: DesktopHandler[] = [];
      let defaults = "";
      for (const app of apps.handlers) {
        if (app.id === apps.defaultHandler) defaults = app.name;
        else if (alternatives.length < 3) alternatives.push(app);
      }
      menu.applications = { path, defaults, alternatives, remote: remoteDocument };
    }
  }
  context.value = menu;
}

export function openWithApplication(path: string, handler: string): void {
  if (restricted) return;
  const result = desktopRequest({ op: "open", path, handler });
  error.value = result.ok ? "" : result.message;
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

export function toggleLocationBar(mode: "buttons" | "entry"): void {
  locationBar.value = locationBar.value === mode ? "hidden" : mode;
}

export function quitWindow(): void {
  if (second) cancelFileJob(second.job);
  if (running !== undefined) {
    cancelFileJob(running);
  }
  for (let i = 0; i < tabs.value.length; i++) {
    disposeTab(tabs.value[i]);
  }
  close();
}

// Prompts ------------------------------------------------------------------

export const promptValue = signal("");

export function openPrompt(
  kind: "location" | "folder" | "file" | "rename" | "search" | "pattern",
  initial: string,
  branch?: Entry
): void {
  const parent = branch?.path || currentTab().cwd;
  if (
    (kind === "file" ||
      kind === "folder" ||
      (kind === "search" && !isRecent() && !mountedParents[currentTab().cwd])) &&
    !requireFolder(parent)
  )
    return;
  const next = makeDialog(kind);
  if (next.kind === "folder") next.text = parent;
  if (kind === "search" && currentTab().searching) initial = currentTab().searchQuery;
  if (kind === "rename") {
    renameSources = branch ? [branch] : targets();
    if (renameSources.length === 0 || (!branch && isTrash())) return;
    const tab = currentTab();
    next.names = renameSources.map((entry) => entryPath(tab, entry));
    initial = renameSources.length === 1 ? renameSources[0].name : "{n}-{#}{e}";
    if (renameSources.length === 1) {
      const item = renameSources[0];
      next.textSelection = renameSelection(initial, item.kind === "dir");
      if (isLauncher(item) && desktopCapabilities().launcherEditor) {
        next.kind = "launcherRename";
        next.renameItem = item;
        next.value = initial;
        dialog.value = next;
        return;
      }
    }
  }
  promptValue.value = initial;
  next.value = initial;
  dialog.value = next;
  focus("explorer-dialog-input");
}

export function openBookmarkRename(index: number): void {
  if (index < 0 || index >= bookmarks.value.length) {
    return;
  }
  promptValue.value = bookmarkLabel(bookmarks.value[index], true);
  const next = makeDialog("bookmarkRename");
  next.value = promptValue.value;
  next.index = index;
  dialog.value = next;
  focus("explorer-dialog-input");
}

export function commitPrompt(value: string): void {
  const current = dialog.value;
  if (current.kind === "") {
    return;
  }
  if (current.kind === "restoreTo") {
    submitRestoreTo(current, value);
    return;
  }
  if (current.kind === "conflict" && pendingTransfer !== undefined) {
    if (!validName(value)) {
      const retry = makeDialog("conflict");
      retry.text = current.text;
      retry.lines = current.lines;
      retry.merge = current.merge;
      retry.mergeTarget = current.mergeTarget;
      retry.replacement = current.replacement;
      retry.value = current.value;
      retry.index = current.index;
      retry.note = error.value;
      openDialog(retry);
      return;
    }
    pendingTransfer.tasks[pendingTransfer.index].destination = joinPath(
      parentPath(current.text),
      value
    );
    continueTransfer();
    return;
  }
  if (current.kind === "changeGroup") {
    changeGroup(current, value);
    return;
  }
  if (current.kind === "permissions") {
    if (current.remoteItems) return;
    const tasks = permissionChanges(current, value);
    if (!tasks) return;
    closeDialog();
    startOperation(tasks, "Change permissions");
    return;
  }
  if (current.kind === "rename") {
    const problem = submitRename(value);
    if (problem !== "") {
      const retry = makeDialog("rename");
      retry.names = current.names;
      retry.note = problem;
      dialog.value = retry;
      focus("explorer-dialog-input");
    }
    return;
  }
  closeDialog();
  if (current.kind === "location") {
    navigateTracked(resolvePath(currentTab().cwd, value));
  } else if (current.kind === "folder") {
    createFolder(value, current.text);
  } else if (current.kind === "file") {
    createFile(value);
  } else if (current.kind === "document" && validName(value)) {
    startOperation(
      [
        {
          action: "copy",
          path: current.value,
          destination: joinPath(currentTab().cwd, value),
          expected: current.text
        }
      ],
      "Create document"
    );
  } else if (current.kind === "search") {
    runSearch(value);
  } else if (current.kind === "pattern") {
    selectPattern(value, !!current.patternAccents, !!current.patternCase);
  } else if (current.kind === "bookmarkRename") {
    renameBookmark(current.index, value);
  }
}

// Catfish searches local folders, including file contents, in its own window.
export function canSearchWithCatfish(): boolean {
  return desktopCapabilities().catfish && currentTab().cwd.startsWith("/");
}
export function searchWithCatfish(query: string): void {
  const path = currentTab().cwd;
  const argv = ["catfish", "--path=" + path];
  if (query) argv.push("--start", query);
  closeDialog();
  const result = desktopRequest({ op: "action", path, argv, startupName: "Catfish" });
  if (!result.ok) error.value = "Cannot open Catfish: " + result.message;
}

export function pendingCapabilities(): string[] {
  const pending: string[] = [];
  const caps = desktopCapabilities();
  if (!caps.icons) {
    pending.push("System icons");
  }
  if (!caps.thumbnails) {
    pending.push("Thumbnails");
  }
  if (!guestApps && !caps.handlers) {
    pending.push("Application handlers");
  }
  if (!caps.terminal) {
    pending.push("Open Terminal here");
  }
  const fs = filesystem({ action: "capabilities" });
  if (!fs.ok || !fs.trash) {
    pending.push("Trash and restore");
  }
  if (!fs.ok || !fs.watch) {
    pending.push("Watch folders");
  }
  return pending;
}
