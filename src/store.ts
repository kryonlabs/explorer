import * as core from "./store-core.c";
import { normalize, isNetworkPath, virtualLabel, breadcrumbTrail, resolveLocation, visitHistory, historyStep } from "./tab-path.c";
import { localSelection } from "./selection.c";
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
  16, 24, 32, 48, 64, 96, 128, 160, 192, 256, 512, 1024
];
export const DEFAULT_ZOOM = [4, 1, 0];
const HISTORY_LIMIT = 64;
export const includeSubfolders = signal(true);
export const includeServerSubfolders = signal(true);
export const matchAccents = signal(false);
export const matchCase = signal(false);

let nextTabId = 0;

function makeTab(cwd: string): Tab {
  nextTabId++;
  return {
    id: "tab-" + nextTabId,
    seenChanges: core.changeCount(),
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
    zoom: DEFAULT_ZOOM[0],
    zoomLevels: DEFAULT_ZOOM.slice(0),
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

export const menuIndex = signal(0);
export const context = signal<ContextMenu>(null);
const bookmarkLabels = signal<Record<string, string>>({});
export const hiddenBookmarks = signal<string[]>([]);
export const bookmarks = signal<string[]>(loadBookmarks());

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

const fileSupport = filesystem({ action: "capabilities" });

export const NETWORK = "network:///";
export const networkNames: Record<string, string> = {};
export const mountedParents: Record<string, string> = {};
export const networkRevision = signal(0);
export const COMPUTER = "computer:///";
export const RECENT = "recent:///";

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

export type ListingTotals = {
  count: number;
  folders: number;
  files: number;
  bytes: number;
  unknown: boolean;
};

// Tabs -----------------------------------------------------------------------

const closedTabs = signal<Tab[]>([]);

export const focusOpenedTabs = signal(true);

// Opening entries and previews --------------------------------------------------

const PREVIEW_LIMIT = 64 * 1024;

export const askScripts = signal(false);
// Set by a launcher that points to a server or a virtual folder.
export const linkedAddress = signal("");

export const includePermissionContents = signal(false);
export const recursivePermissions = signal(false);
export const childMode = signal("644");
export const groupChoices = signal<{ gid: number; name?: string }[]>([]);
export const permissionAction = signal("");
const grantBits = signal(0);
const removeBits = signal(0);
const executeMask = 0o111;

export type PermissionChange = {
  action: "chmod";
  path: string;
  expected: string;
  mode: number;
  fileMode?: number;
};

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

// Bound link reads to the visible page, even for Select All in large folders.
export const propertyPageSize = 6;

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

export const propertyError = signal("");

// View settings ------------------------------------------------------------------

export const expandable = signal(true);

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

// File operations ------------------------------------------------------------------

export const undoLabel = signal("");
export const redoLabel = signal("");
export const busy = signal(false);
export const verifyCopies = signal(false);
export const verifyServerCopies = signal(false);
export const secondPaused = signal(false);
export const secondProgress = signal("");
export const confirmTrash = signal(false);
type Waiting = { tasks: FileTask[]; move: boolean; label: string };
export const queued = signal<Waiting[]>([]);
export const paused = signal(false);
export const progress = signal("");
export const operations = signal<string[]>([]);

type ServerReplay = (undoing: boolean) => boolean;
export const serverHistoryPending = signal(false);
export const undoLimit = signal(64);

export const revealPaths = signal<string[]>([]);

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

type CopyNames = {
  reserved: Record<string, boolean>;
  numbers: Record<string, number>;
};

export const explainTemplates = signal(
  Number(readData("explorer", "explain-templates", "1")) === 1
);
export const templatePageSize = signal(50);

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

// Prompts ------------------------------------------------------------------

export const promptValue = signal("");

export function makeDialog(kind: string): Dialog { return core.makeDialog(kind); }
export function openInfo(title: string, lines: string[]): void { core.openInfo(title, lines); }
export function openDialog(next: Dialog): void { core.openDialog(next); }
export function closeDialog(): void { core.closeDialog(); }
export function showOperations(): void { core.showOperations(); }
export function recordOperation(record: string): void { core.recordOperation(record); }
export function setUndoLimit(limit: number): void { core.setUndoLimit(limit); }
export function recordServerHistory(
  direction: "" | "undo" | "redo",
  item?: { action: string; count: number; server: ServerReplay; downloads: string[] }
): void { core.recordServerHistory(direction, item); }
export function undo(): void { core.undo(); }
export function redo(): void { core.redo(); }
export function cancelSecond(): void { core.cancelSecond(); }
export function pauseSecond(): void { core.pauseSecond(); }
export function cancelOperation(): void { core.cancelOperation(); }
export function togglePause(): void { core.togglePause(); }
export function quitWindow(): void { core.quitWindow(); }
export function removeQueued(index: number): void { core.removeQueued(index); }
export function confirmDelete(names: string[]): void { core.confirmDelete(names); }
export function serverPath(path: string): boolean { return core.serverPath(path); }
export function searchSubfolders(): boolean { return core.searchSubfolders(); }
export function toggleSearchSubfolders(): void { core.toggleSearchSubfolders(); }
export function localFilesChanged(): void { core.localFilesChanged(); }
export function editLocation(): void { core.editLocation(); }
export function currentTab(): Tab { return core.currentTab(); }
export function bookmarkLabel(path: string, compact: boolean): string { return core.bookmarkLabel(path, compact); }
export function toggleBookmark(path: string): void { core.toggleBookmark(path); }
export function disposeTab(tab: Tab): void { core.disposeTab(tab); }
export function visitMounted(
  uri: string,
  name: string,
  parent: string = NETWORK
): void { core.visitMounted(uri, name, parent); }
export function isNetwork(path: string): boolean { return core.isNetwork(path); }
export function virtualName(path: string): string { return core.virtualName(path); }
export function breadcrumbPaths(cwd: string): string[] { return core.breadcrumbPaths(cwd); }
export function isRecent(): boolean { return core.isRecent(); }
export function refreshTab(tab: Tab): Tab { return core.refreshTab(tab); }
export function tickTab(tab: Tab, time: number): Tab { return core.tickTab(tab, time); }
export function tickFilesystem(time: number): boolean { return core.tickFilesystem(time); }
export function selectionCount(selected: boolean[]): number { return core.selectionCount(selected); }
export function toggleStatusField(index: number): void { core.toggleStatusField(index); }
export function listingMessage(tab: Tab): string { return core.listingMessage(tab); }
export function listingTotals(): ListingTotals { return core.listingTotals(); }
export function countItem(
  totals: ListingTotals,
  folder: boolean,
  file: boolean,
  size?: number
): void { core.countItem(totals, folder, file, size); }
export function describeItems(
  totals: ListingTotals,
  selected: boolean,
  scope: string,
  hidden: number,
  single?: Entry
): string { return core.describeItems(totals, selected, scope, hidden, single); }
export function reload(): void { core.reload(); }
export function resolvePath(base: string, input: string): string { return core.resolvePath(base, input); }
export function navigate(path: string, track: boolean): void { core.navigate(path, track); }
export function navigateTracked(path: string): void { core.navigateTracked(path); }
export function jumpHistory(previous: boolean, distance: number): void { core.jumpHistory(previous, distance); }
export function goBack(): void { core.goBack(); }
export function goForward(): void { core.goForward(); }
export function goUp(): void { core.goUp(); }
export function goHome(): void { core.goHome(); }
export function rememberClosed(tab: Tab): void { core.rememberClosed(tab); }
export function canReopen(): boolean { return core.canReopen(); }
export function reopenTab(): void { core.reopenTab(); }
export function closeOtherTabs(): void { core.closeOtherTabs(); }
export function moveTab(delta: number): void { core.moveTab(delta); }
export function openFolderTab(path: string): void { core.openFolderTab(path); }
export function prepareFolderTab(path?: string): Tab | undefined { return core.prepareFolderTab(path); }
export function newTab(path?: string, foreground = true): void { core.newTab(path, foreground); }
export function closeTab(index = active.value): void { core.closeTab(index); }
export function switchTab(delta: number): void { core.switchTab(delta); }
export function selectTab(index: number): void { core.selectTab(index); }
export function selectRemote(remote: RemoteSelection): void { core.selectRemote(remote); }
export function selectAll(): void { core.selectAll(); }
export function invertSelection(): void { core.invertSelection(); }
export function clearSelection(): void { core.clearSelection(); }
export function selectPattern(
  pattern: string,
  accents = false,
  sensitive = false
): void { core.selectPattern(pattern, accents, sensitive); }
export function clickRow(index: number, ctrl: boolean, shift: boolean): void { core.clickRow(index, ctrl, shift); }
export function moveFocus(delta: number, extend: boolean, ctrl: boolean): void { core.moveFocus(delta, extend, ctrl); }
export function spaceToggle(): void { core.spaceToggle(); }
export function firstSelected(): number { return core.firstSelected(); }
export function selectedNames(): string[] { return core.selectedNames(); }
export function targetIndex(): number { return core.targetIndex(); }
export function selectedEntry(): Entry | undefined { return core.selectedEntry(); }
export function entryPath(tab: Tab, entry: Entry): string { return core.entryPath(tab, entry); }
export function activate(index: number): void { core.activate(index); }
export function openPath(path: string): void { core.openPath(path); }
export function openSelectedFolders(windows: boolean): void { core.openSelectedFolders(windows); }
export function canOpenWindow(path: string): boolean { return core.canOpenWindow(path); }
export function launchFolderWindow(path: string) { return core.launchFolderWindow(path); }
export function openFolderBatch(
  paths: string[],
  windows: boolean,
  confirmed = false
): void { core.openFolderBatch(paths, windows, confirmed); }
export function isLauncher(item: Entry): boolean { return core.isLauncher(item); }
export function editLauncher(index: number): void { core.editLauncher(index); }
export function chooseLauncherRename(edit: boolean): void { core.chooseLauncherRename(edit); }
export function canRun(index: number): boolean { return core.canRun(index); }
export function askRun(index: number): void { core.askRun(index); }
export function confirmRun(inTerminal: boolean = false, trust: boolean = false): void { core.confirmRun(inTerminal, trust); }
export function confirmOpen(): void { core.confirmOpen(); }
export function previewFocused(): void { core.previewFocused(); }
export function editGroup(explicit?: Entry[]): void { core.editGroup(explicit); }
export function editPermissions(explicit?: Entry[], remote?: NetworkLocation[]): void { core.editPermissions(explicit, remote); }
export function resetPermissionChanges(): void { core.resetPermissionChanges(); }
export function mixedPermissions(): boolean { return core.mixedPermissions(); }
export function permissionMixed(bit: number): boolean { return core.permissionMixed(bit); }
export function permissionShortcut(): string { return core.permissionShortcut(); }
export function adjustPermissions(): void { core.adjustPermissions(); }
export function permissionSet(bit: number): boolean { return core.permissionSet(bit); }
export function togglePermission(bit: number): void { core.togglePermission(bit); }
export function permissionPreview(): string { return core.permissionPreview(); }
export function permissionChanges(
  current: Dialog,
  value: string
): PermissionChange[] | undefined { return core.permissionChanges(current, value); }
export function propertyPage(index: number): void { core.propertyPage(index); }
export function showSelectionProperties(
  selection: Entry[],
  details: string[],
  remoteItems?: NetworkLocation[]
): void { core.showSelectionProperties(selection, details, remoteItems); }
export function addApplicationDetails(
  lines: string[],
  location: DesktopLocation
): void { core.addApplicationDetails(lines, location); }
export function editPropertyName(entry: Entry, remote?: NetworkLocation): void { core.editPropertyName(entry, remote); }
export function showProperties(explicit?: Entry[]): void { core.showProperties(explicit); }
export function iconSize(tab: Tab): number { return core.iconSize(tab); }
export function canExpand(tab: Tab, entry: Entry): boolean { return core.canExpand(tab, entry); }
export function toggleExpanded(index: number): void { core.toggleExpanded(index); }
export function modeIndex(mode: ViewMode): number { return core.modeIndex(mode); }
export function setViewMode(mode: ViewMode): void { core.setViewMode(mode); }
export function canSortBy(mode: SortMode): boolean { return core.canSortBy(mode); }
export function sortCommand(id: string): void { core.sortCommand(id); }
export function setSortMode(mode: SortMode, descending?: boolean): void { core.setSortMode(mode, descending); }
export function toggleHidden(): void { core.toggleHidden(); }
export function changeZoom(direction: number): void { core.changeZoom(direction); }
export function targets(): Entry[] { return core.targets(); }
export function validName(name: string): boolean { return core.validName(name); }
export function createFolder(name: string, parent = currentTab().cwd): void { core.createFolder(name, parent); }
export function createFile(name: string): void { core.createFile(name); }
export function renamePreview(): string[] { return core.renamePreview(); }
export function submitRenameNames(
  items: Entry[],
  paths: string[],
  names: string[]
): string { return core.submitRenameNames(items, paths, names); }
export function isTrashPath(path: string): boolean { return core.isTrashPath(path); }
export function isTrash(): boolean { return core.isTrash(); }
export function resolveTrash(): string { return core.resolveTrash(); }
export function showTrash(): void { core.showTrash(); }
export function removeFromRecent(): void { core.removeFromRecent(); }
export function trashSelected(): void { core.trashSelected(); }
export function restoreSelected(show = false): void { core.restoreSelected(show); }
export function restoreToFolder(): void { core.restoreToFolder(); }
export function confirmTrashDrop(paths: string[]): void { core.confirmTrashDrop(paths); }
export function askDelete(): void { core.askDelete(); }
export function emptyTrash(): void { core.emptyTrash(); }
export function copySelection(cut: boolean, branch?: Entry): void { core.copySelection(cut, branch); }
export function applyConflicts(keep: boolean): void { core.applyConflicts(keep); }
export function replaceConflict(all: boolean): void { core.replaceConflict(all); }
export function mergeConflict(all = false): void { core.mergeConflict(all); }
export function confirmRestoreParents(): void { core.confirmRestoreParents(); }
export function skipConflict(): void { core.skipConflict(); }
export function pastePaths(
  paths: string[],
  cut: boolean,
  destination: string,
  link = false
): void { core.pastePaths(paths, cut, destination, link); }
export function sendSelection(
  items: Entry[],
  paths: string[],
  destination: string,
  link: boolean
): void { core.sendSelection(items, paths, destination, link); }
export function transferSelection(destination: string, move: boolean): void { core.transferSelection(destination, move); }
export function duplicateSelection(): void { core.duplicateSelection(); }
export function makeLink(): void { core.makeLink(); }
export function toggleTemplateHelp(): void { core.toggleTemplateHelp(); }
export function visitTemplates(): void { core.visitTemplates(); }
export function confirmTemplates(): void { core.confirmTemplates(); }
export function chooseTemplate(): void { core.chooseTemplate(); }
export function templatePage(direction: number): void { core.templatePage(direction); }
export function nameDocument(index: number): void { core.nameDocument(index); }
export function canChooseApplication(): boolean { return core.canChooseApplication(); }
export function selectGuestApplication(app: DesktopHandler): void { core.selectGuestApplication(app); }
export function openWith(changeDefault: boolean = false, explicit?: Entry): void { core.openWith(changeDefault, explicit); }
export function confirmDefault(): void { core.confirmDefault(); }
export function openTerminalHere(index: number = firstSelected()): void { core.openTerminalHere(index); }
export function duplicateName(name: string, number = 1): string { return core.duplicateName(name, number); }
export function orderResults(tab: Tab): Tab { return core.orderResults(tab); }
export function runSearch(query: string, recursive = searchSubfolders()): void { core.runSearch(query, recursive); }
export function canImportBookmarks(): boolean { return core.canImportBookmarks(); }
export function importBookmarks(): void { core.importBookmarks(); }
export function addBookmarks(): void { core.addBookmarks(); }
export function addFolderBookmarks(folders: string[]): void { core.addFolderBookmarks(folders); }
export function removeBookmark(index: number): void { core.removeBookmark(index); }
export function moveBookmark(index: number, delta: number): void { core.moveBookmark(index, delta); }
export function renameBookmark(index: number, value: string): void { core.renameBookmark(index, value); }
export function insideTrash(path: string): boolean { return core.insideTrash(path); }
export function openTreeMenu(x: number, y: number, path: string): void { core.openTreeMenu(x, y, path); }
export function inspectFolder(path: string): Entry | undefined { return core.inspectFolder(path); }
export function sidebarFolderAction(id: string, branch: Entry): void { core.sidebarFolderAction(id, branch); }
export function openContextMenu(
  x: number,
  y: number,
  index: number,
  scope: ContextScope = "files",
  remoteDocument?: NetworkLocation
): void { core.openContextMenu(x, y, index, scope, remoteDocument); }
export function openWithApplication(path: string, handler: string): void { core.openWithApplication(path, handler); }
export function closeContextMenu(): void { core.closeContextMenu(); }
export function setMenuIndex(index: number): void { core.setMenuIndex(index); }
export function toggleSidebar(): void { core.toggleSidebar(); }
export function toggleMenubar(): void { core.toggleMenubar(); }
export function toggleLocationBar(mode: "buttons" | "entry"): void { core.toggleLocationBar(mode); }
export function openPrompt(
  kind: "location" | "folder" | "file" | "rename" | "search" | "pattern",
  initial: string,
  branch?: Entry
): void { core.openPrompt(kind, initial, branch); }
export function openBookmarkRename(index: number): void { core.openBookmarkRename(index); }
export function commitPrompt(value: string): void { core.commitPrompt(value); }
export function canSearchWithCatfish(): boolean { return core.canSearchWithCatfish(); }
export function searchWithCatfish(query: string): void { core.searchWithCatfish(query); }
export function pendingCapabilities(): string[] { return core.pendingCapabilities(); }
function tryLaunch(path: string, id: string): boolean { try { launchGuest(path, id); return true; } catch { return false; } }
function pathExists(path: string): boolean { return filesystem({action:"stat",path}).ok; }
function stringify(value: unknown): string { return JSON.stringify(value); }
core.bindStore({
  COMPUTER, DEFAULT_ZOOM, HISTORY_LIMIT, NETWORK, PREVIEW_LIMIT,
  RECENT, ZOOM_LEVELS, active, addAllocation, allowParallelCopy,
  appendSizes, askScripts, baseName, bookmarkAddress, bookmarkLabels,
  bookmarks, breadcrumbTrail, busy, byteCount, cancelFileJob,
  childMode, chooseGuest, chooseHandler, clipboard, close,
  closeBranches, closeDirectory, closedTabs, configDirectory, confirmTrash,
  context, copyMode, decodeURIComponent: (name: string) => decodeURIComponent(name), desktopCapabilities, desktopHandlers,
  desktopRequest, dialog, directCopy, directoryEntries, editingLocation,
  entryType, env, error, executeMask, expandable,
  expandedName, expandedRows, explainTemplates, fileEntry, fileSupport,
  filesystem, focus, focusOpenedTabs, forgetBookmarkShortcut, formatSize,
  grantBits, groupChoices, gtkBookmarks, guestApps, guestDetails,
  hiddenBookmarks, hiddenNames, historyStep, homeDirectory, includePermissionContents,
  includeServerSubfolders, includeSubfolders, inspectLauncher, isHidden, isNetworkPath,
  joinPath, lastOf, linkedAddress, listDir, localFilePath,
  localSelection, locationBar, locationText, makeTab, matchAccents,
  matchCase, matchSelectionPattern, menuIndex, menubarVisible, modifiedLabel,
  mountedDevices, mountedParents, networkNames, networkRevision, normalize,
  openDirectory, operations, parentPath, pathExists, paused,
  permissionAction, permissions, planRenames, pollGuestApps, progress,
  promptValue, propertyError, propertyPageSize, queued, recentFiles,
  recursivePermissions, redoLabel, refreshBranches, refreshDirectory, removeBits,
  renameSelection, resolveLocation, restricted, revealPaths, reverseFileJob,
  searchKey, searchMatches, secondPaused, secondProgress, serverAddress,
  serverHistoryPending, setGuestDefault, sidebarVisible, sortOptions, sortedEntries,
  startFileJob, status, statusFields, statusOptions, stepFileJob,
  stringify, tabs, templateFolder, templatePageSize, tickBranches,
  tickDirectory, toLower, tryLaunch, undoLabel, undoLimit,
  verifyCopies, virtualLabel, visitHistory, writeData, writeFiles
});
