import { intermediateMode, intermediateModes, copyMode, copyModes } from "./copy-policy";
import { embeddedPreview, togglePlacement } from "./preview-pane";
import { shortcutEmblems } from "./marks";
import { changeWindowIcon } from "./artwork";
import {
  automount,
  configureVolumeManager,
  hiddenDevices,
  savedDeviceKeys,
  toggleAutomount,
  toggleVolumeManager,
  volumeManager
} from "./devices";
import { rememberSize, toggleSize, canFrame, clientFrame, toggleFrame } from "./geometry";
import { desktopCapabilities } from "ziran/desktop/desktop";
import { visiblePlaces } from "./places";
import { loadShortcuts } from "./shortcuts";
import { beginShortcuts, ShortcutEditor, editingShortcuts } from "./shortcut-editor";
import { reopen, toggleSession } from "./session";
import { editToolbar, ToolbarEditor, toolbarEditing } from "./toolbar-editor";
import { loadToolbar } from "./toolbar";
import { ActionManager, managingSignal, manage } from "./actions-ui.c";
import { actions, loadActions } from "./actions";
import { readData, signal, writeData } from "ziran";

import {
  active,
  statusFields,
  askScripts,
  verifyCopies,
  includePermissionContents,
  verifyServerCopies,
  confirmTrash,
  undoLimit,
  templatePageSize,
  explainTemplates,
  toggleTemplateHelp,
  setUndoLimit,
  focusOpenedTabs,
  currentTab,
  includeSubfolders,
  includeServerSubfolders,
  expandable,
  matchAccents,
  matchCase,
  menubarVisible,
  orderResults,
  locationBar,
  reload,
  sidebarVisible,
  tabs,
  ZOOM_LEVELS,
  setViewMode,
  toggleHidden,
  changeZoom
} from "./store";
import type { Tab } from "./store";
import {
  activatePane,
  activePane,
  focusFiles,
  split,
  treeVisible,
  middleWindow,
  splitRatio
} from "./navigation";
import {
  binarySizes,
  caseSensitive,
  dateStyles,
  dateFormat,
  customDate,
  serverThumbnails,
  thumbnails,
  thumbnailLimit,
  showEmblems,
  showHighlights,
  foldersFirst
} from "./model";
import { hiddenNames, isHidden } from "./model";
import type { ViewMode } from "./model";

import type { Element } from "ziran";
import * as core from "./preferences.c";
const managing = managingSignal();

export const compactChars = signal(20);
export const smallToolbar = signal(false);
export const symbolicToolbar = signal(false);
export const symbolicSidebar = signal(false);
export const showDelete = signal(true);
export const launcherNames = signal(true);
export const folderCounts = signal(false);
export const serverFolderCounts = signal(false);
export const frameThumbnails = signal(false);
export const treeEmblems = signal(true);
export const treeLines = signal(false);
export const placeSize = signal(20);
export const treeSize = signal(16);
export const stackPanes = signal(false);
export const fullTabPaths = signal(false);
export const middleClose = signal(true);
export const wheelZoomEnabled = signal(true);
export const wheelHistory = signal(false);
export const confirmClose = signal(false);
export const alwaysTabs = signal(false);
export const startSplit = signal(false);
export const preferTabs = signal(false);
export const fullTitle = signal(false);
export const titleSuffix = signal(true);
export const preferencesOpen = signal(false);
export const statusbarVisible = signal(true);
export const singleClick = signal(false);
export const beside = signal(false);
export const hoverDelay = signal(0);
const remember = signal(true);
const defaultView = signal<ViewMode | "last">("last");
const category = signal("Windows");

// Bind after module initialization. Store and navigation import our signals too.
function bindings() {
  const settings = {
    binary: binarySizes,
    sensitive: caseSensitive,
    date: dateFormat,
    customDate,
    serverThumbnails,
    thumbnails,
    thumbnailLimit,
    shortcutEmblems,
    emblems: showEmblems,
    highlights: showHighlights,
    reopen,
    stackPanes,
    fullTabPaths,
    middleClose,
    focusOpenedTabs,
    middleWindow,
    wheelZoomEnabled,
    wheelHistory,
    alwaysTabs,
    startSplit,
    preferTabs,
    fullTitle,
    titleSuffix,
    askScripts,
    copyMode,
    intermediateMode,
    verifyCopies,
    includePermissionContents,
    verifyServerCopies,
    confirmClose,
    undoLimit,
    templatePageSize,
    compactChars,
    changeWindowIcon,
    smallToolbar,
    symbolicToolbar,
    symbolicSidebar,
    showDelete,
    folderCounts,
    serverFolderCounts,
    launcherNames,
    frameThumbnails,
    treeEmblems,
    treeLines,
    placeSize,
    treeSize,
    confirmTrash,
    recursive: includeSubfolders,
    recursiveServer: includeServerSubfolders,
    matchCase,
    matchAccents,
    singleClick,
    beside,
    expandable,
    hover: hoverDelay,
    foldersFirst,
    remember,
    defaultView,
    sidebar: sidebarVisible,
    menubar: menubarVisible,
    statusbar: statusbarVisible,
    statusFields,
    places: visiblePlaces,
    automount,
    volumeManager,
    locationBar,
    tree: treeVisible
  };
  return {
    settings,
    hiddenDevices,
    category,
    preferencesOpen,
    splitRatio,
    clientFrame,
    canFrame,
    rememberSize,
    embeddedPreview,
    explainTemplates,
    editingShortcuts,
    toolbarEditing,
    managing,
    copyModes,
    intermediateModes,
    dateStyles,
    zoomCount: ZOOM_LEVELS.length,
    currentTab,
    desktopCapabilities,
    toggleSession,
    toggleSize,
    toggleFrame,
    togglePlacement,
    toggleTemplateHelp,
    toggleAutomount,
    toggleVolumeManager,
    configureVolumeManager,
    setViewMode,
    toggleHidden,
    changeZoom,
    setUndoLimit,
    beginShortcuts,
    editToolbar,
    manage,
    focusFiles,
    ShortcutEditor,
    ToolbarEditor,
    ActionManager,
    savedDeviceKeys,
    save,
    reorder,
    restoreView,
    selectedHidden
  };
}

function save(): void {
  writeData("explorer", "preferences", core.encodePreferences());
}
function selectedHidden(): boolean {
  const tab = currentTab();
  const names = tab.cwd.startsWith("/") ? hiddenNames(tab.cwd) : undefined;
  return tab.entries.some(
    (entry, i) => tab.selected[i] && isHidden(entry.name, entry.kind === "file", names)
  );
}
function restoreView(view: Partial<Tab>, refresh: boolean): void {
  const tab = currentTab();
  const list = tabs.value.slice();
  list[active.value] = { ...tab, ...view };
  tabs.value = list;
  if (view.viewMode && view.viewMode !== "list" && tab.branches?.length)
    setViewMode(view.viewMode);
  if (refresh) reload();
}
function reorder(): void {
  // Reorder snapshots without replacing open directory or search cursors.
  const pane = activePane.value;
  tabs.value = tabs.value.map((tab) => orderResults(tab));
  if (split.value) {
    activatePane(1 - pane);
    tabs.value = tabs.value.map((tab) => orderResults(tab));
    activatePane(pane);
  }
}
export function loadPreferences(): void {
  loadActions();
  loadShortcuts(actions.value);
  loadToolbar();
  core.initializePreferences(
    bindings(),
    readData("explorer", "preferences", "{}"),
    Number(readData("explorer", "split-ratio", "50"))
  );
}
export function saveSplitRatio(): void {
  writeData("explorer", "split-ratio", String(splitRatio.value));
}
// Embedded windows mount the shell before the first frame binds the store.
export function Preferences(): Element | null {
  return preferencesOpen.value ? core.Preferences() : null;
}
export {
  tickPreferences,
  hasFolderSettings,
  clearFolderSettings,
  openPreferences,
  openShortcuts,
  openToolbar,
  openActions,
  toggleExpandable,
  toggleHighlights
} from "./preferences.c";
