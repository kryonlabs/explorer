import type { Entry, SortMode, ViewMode } from "./model";
import type { Branch } from "./expanded";
import type { DesktopHandler, NetworkLocation } from "ziran/desktop/desktop";
import type { Directory } from "ziran/namespace/directory";
import type { FileTask } from "ziran/namespace/operations";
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

export type ListingTotals = {
  count: number;
  folders: number;
  files: number;
  bytes: number;
  unknown: boolean;
};
export type PermissionChange = {
  action: "chmod";
  path: string;
  expected: string;
  mode: number;
  fileMode?: number;
};
type ServerReplay = (undoing: boolean) => boolean;
type Waiting = { tasks: FileTask[]; move: boolean; label: string };

import { initializeStore } from "./store-core.c";
export type StoreState = {
  ZOOM_LEVELS: number[];
  DEFAULT_ZOOM: number[];
  includeSubfolders: { value: boolean };
  includeServerSubfolders: { value: boolean };
  matchAccents: { value: boolean };
  matchCase: { value: boolean };
  hiddenBookmarks: { value: string[] };
  homeDirectory: string;
  desktopFolder: string;
  templateFolder: string;
  tabs: { value: Tab[] };
  active: { value: number };
  clipboard: { value: Clipboard };
  dialog: { value: Dialog };
  status: { value: string };
  error: { value: string };
  sidebarVisible: { value: boolean };
  menubarVisible: { value: boolean };
  locationBar: { value: "buttons" | "entry" | "hidden" };
  locationText: { value: string };
  editingLocation: { value: boolean };
  menuIndex: { value: number };
  context: { value: ContextMenu };
  bookmarks: { value: string[] };
  NETWORK: string;
  networkNames: Record<string, string>;
  mountedParents: Record<string, string>;
  networkRevision: { value: number };
  COMPUTER: string;
  RECENT: string;
  statusOptions: string[];
  statusFields: { value: boolean[] };
  focusOpenedTabs: { value: boolean };
  askScripts: { value: boolean };
  linkedAddress: { value: string };
  includePermissionContents: { value: boolean };
  recursivePermissions: { value: boolean };
  childMode: { value: string };
  groupChoices: { value: { gid: number; name?: string }[] };
  permissionAction: { value: string };
  propertyPageSize: number;
  propertyError: { value: string };
  expandable: { value: boolean };
  sortOptions: { mode: SortMode; label: string }[];
  undoLabel: { value: string };
  redoLabel: { value: string };
  busy: { value: boolean };
  verifyCopies: { value: boolean };
  verifyServerCopies: { value: boolean };
  secondPaused: { value: boolean };
  secondProgress: { value: string };
  confirmTrash: { value: boolean };
  queued: { value: Waiting[] };
  paused: { value: boolean };
  progress: { value: string };
  operations: { value: string[] };
  serverHistoryPending: { value: boolean };
  undoLimit: { value: number };
  revealPaths: { value: string[] };
  explainTemplates: { value: boolean };
  templatePageSize: { value: number };
  promptValue: { value: string };
};
const state = initializeStore();
export const ZOOM_LEVELS = state.ZOOM_LEVELS;
export const DEFAULT_ZOOM = state.DEFAULT_ZOOM;
export const includeSubfolders = state.includeSubfolders;
export const includeServerSubfolders = state.includeServerSubfolders;
export const matchAccents = state.matchAccents;
export const matchCase = state.matchCase;
export const hiddenBookmarks = state.hiddenBookmarks;
export const homeDirectory = state.homeDirectory;
export const desktopFolder = state.desktopFolder;
export const templateFolder = state.templateFolder;
export const tabs = state.tabs;
export const active = state.active;
export const clipboard = state.clipboard;
export const dialog = state.dialog;
export const status = state.status;
export const error = state.error;
export const sidebarVisible = state.sidebarVisible;
export const menubarVisible = state.menubarVisible;
export const locationBar = state.locationBar;
export const locationText = state.locationText;
export const editingLocation = state.editingLocation;
export const menuIndex = state.menuIndex;
export const context = state.context;
export const bookmarks = state.bookmarks;
export const NETWORK = state.NETWORK;
export const networkNames = state.networkNames;
export const mountedParents = state.mountedParents;
export const networkRevision = state.networkRevision;
export const COMPUTER = state.COMPUTER;
export const RECENT = state.RECENT;
export const statusOptions = state.statusOptions;
export const statusFields = state.statusFields;
export const focusOpenedTabs = state.focusOpenedTabs;
export const askScripts = state.askScripts;
export const linkedAddress = state.linkedAddress;
export const includePermissionContents = state.includePermissionContents;
export const recursivePermissions = state.recursivePermissions;
export const childMode = state.childMode;
export const groupChoices = state.groupChoices;
export const permissionAction = state.permissionAction;
export const propertyPageSize = state.propertyPageSize;
export const propertyError = state.propertyError;
export const expandable = state.expandable;
export const sortOptions = state.sortOptions;
export const undoLabel = state.undoLabel;
export const redoLabel = state.redoLabel;
export const busy = state.busy;
export const verifyCopies = state.verifyCopies;
export const verifyServerCopies = state.verifyServerCopies;
export const secondPaused = state.secondPaused;
export const secondProgress = state.secondProgress;
export const confirmTrash = state.confirmTrash;
export const queued = state.queued;
export const paused = state.paused;
export const progress = state.progress;
export const operations = state.operations;
export const serverHistoryPending = state.serverHistoryPending;
export const undoLimit = state.undoLimit;
export const revealPaths = state.revealPaths;
export const explainTemplates = state.explainTemplates;
export const templatePageSize = state.templatePageSize;
export const promptValue = state.promptValue;
export {
  userFolder,
  makeDialog,
  openInfo,
  openDialog,
  closeDialog,
  showOperations,
  recordOperation,
  setUndoLimit,
  undo,
  redo,
  cancelSecond,
  pauseSecond,
  cancelOperation,
  togglePause,
  quitWindow,
  removeQueued,
  confirmDelete,
  serverPath,
  searchSubfolders,
  toggleSearchSubfolders,
  localFilesChanged,
  editLocation,
  currentTab,
  bookmarkLabel,
  toggleBookmark,
  disposeTab,
  isNetwork,
  virtualName,
  breadcrumbPaths,
  isRecent,
  refreshTab,
  tickTab,
  tickFilesystem,
  selectionCount,
  toggleStatusField,
  listingMessage,
  listingTotals,
  reload,
  resolvePath,
  navigate,
  navigateTracked,
  jumpHistory,
  goBack,
  goForward,
  goUp,
  goHome,
  rememberClosed,
  canReopen,
  reopenTab,
  closeOtherTabs,
  moveTab,
  openFolderTab,
  switchTab,
  selectTab,
  selectRemote,
  selectAll,
  invertSelection,
  clearSelection,
  clickRow,
  moveFocus,
  spaceToggle,
  firstSelected,
  selectedNames,
  targetIndex,
  selectedEntry,
  entryPath,
  activate,
  openPath,
  openSelectedFolders,
  canOpenWindow,
  launchFolderWindow,
  isLauncher,
  editLauncher,
  chooseLauncherRename,
  canRun,
  askRun,
  confirmOpen,
  previewFocused,
  resetPermissionChanges,
  mixedPermissions,
  permissionMixed,
  permissionShortcut,
  adjustPermissions,
  permissionSet,
  togglePermission,
  permissionPreview,
  permissionChanges,
  propertyPage,
  addApplicationDetails,
  iconSize,
  canExpand,
  toggleExpanded,
  modeIndex,
  setViewMode,
  canSortBy,
  sortCommand,
  toggleHidden,
  changeZoom,
  targets,
  validName,
  createFile,
  renamePreview,
  submitRenameNames,
  isTrashPath,
  isTrash,
  resolveTrash,
  showTrash,
  removeFromRecent,
  trashSelected,
  restoreToFolder,
  confirmTrashDrop,
  askDelete,
  emptyTrash,
  applyConflicts,
  replaceConflict,
  confirmRestoreParents,
  skipConflict,
  sendSelection,
  transferSelection,
  duplicateSelection,
  makeLink,
  toggleTemplateHelp,
  visitTemplates,
  confirmTemplates,
  chooseTemplate,
  templatePage,
  nameDocument,
  canChooseApplication,
  selectGuestApplication,
  confirmDefault,
  orderResults,
  canImportBookmarks,
  importBookmarks,
  addBookmarks,
  addFolderBookmarks,
  removeBookmark,
  moveBookmark,
  renameBookmark,
  insideTrash,
  openTreeMenu,
  inspectFolder,
  sidebarFolderAction,
  openWithApplication,
  closeContextMenu,
  setMenuIndex,
  toggleSidebar,
  toggleMenubar,
  toggleLocationBar,
  openBookmarkRename,
  commitPrompt,
  canSearchWithCatfish,
  searchWithCatfish,
  pendingCapabilities
} from "./store-core.c";

// ZX requires fixed arity at the C boundary. C supplies all defaults.
import * as core from "./store-core.c";
export function recordServerHistory(
  direction: "" | "undo" | "redo",
  item?: { action: string; count: number; server: ServerReplay; downloads: string[] }
): void {
  core.recordServerHistory(direction, item);
}

export function visitMounted(uri: string, name: string, parent?: string): void {
  core.visitMounted(uri, name, parent);
}

export function countItem(totals: ListingTotals, folder: boolean, file: boolean, size?: number): void {
  core.countItem(totals, folder, file, size);
}

export function describeItems(totals: ListingTotals, selected: boolean, scope: string, hidden: number, single?: Entry): string {
  return core.describeItems(totals, selected, scope, hidden, single);
}

export function prepareFolderTab(path?: string): Tab | undefined {
  return core.prepareFolderTab(path);
}

export function newTab(path?: string, foreground?: boolean): void {
  core.newTab(path, foreground);
}

export function closeTab(index?: number): void {
  core.closeTab(index);
}

export function selectPattern(pattern: string, accents?: boolean, sensitive?: boolean): void {
  core.selectPattern(pattern, accents, sensitive);
}

export function openFolderBatch(paths: string[], windows: boolean, confirmed?: boolean): void {
  core.openFolderBatch(paths, windows, confirmed);
}

export function confirmRun(inTerminal?: boolean, trust?: boolean): void {
  core.confirmRun(inTerminal, trust);
}

export function editGroup(explicit?: Entry[]): void {
  core.editGroup(explicit);
}

export function editPermissions(explicit?: Entry[], remote?: NetworkLocation[]): void {
  core.editPermissions(explicit, remote);
}

export function showSelectionProperties(selection: Entry[], details: string[], remoteItems?: NetworkLocation[]): void {
  core.showSelectionProperties(selection, details, remoteItems);
}

export function editPropertyName(entry: Entry, remote?: NetworkLocation): void {
  core.editPropertyName(entry, remote);
}

export function showProperties(explicit?: Entry[]): void {
  core.showProperties(explicit);
}

export function setSortMode(mode: SortMode, descending?: boolean): void {
  core.setSortMode(mode, descending);
}

export function createFolder(name: string, parent?: string): void {
  core.createFolder(name, parent);
}

export function restoreSelected(show?: boolean): void {
  core.restoreSelected(show);
}

export function copySelection(cut: boolean, branch?: Entry): void {
  core.copySelection(cut, branch);
}

export function mergeConflict(all?: boolean): void {
  core.mergeConflict(all);
}

export function pastePaths(paths: string[], cut: boolean, destination: string, link?: boolean): void {
  core.pastePaths(paths, cut, destination, link);
}

export function openWith(changeDefault?: boolean, explicit?: Entry): void {
  core.openWith(changeDefault, explicit);
}

export function openTerminalHere(index?: number): void {
  core.openTerminalHere(index);
}

export function duplicateName(name: string, number?: number): string {
  return core.duplicateName(name, number);
}

export function runSearch(query: string, recursive?: boolean): void {
  core.runSearch(query, recursive);
}

export function openContextMenu(x: number, y: number, index: number, scope?: ContextScope, remoteDocument?: NetworkLocation): void {
  core.openContextMenu(x, y, index, scope, remoteDocument);
}

export function openPrompt(kind: "location" | "folder" | "file" | "rename" | "search" | "pattern", initial: string, branch?: Entry): void {
  core.openPrompt(kind, initial, branch);
}
