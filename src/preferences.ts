import { intermediateMode, intermediateModes, copyMode, copyModes } from "./copy-policy";
import { embeddedPreview, togglePlacement } from "./preview-pane.c";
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
import { loadShortcuts } from "./shortcut-state.c";
import { beginShortcuts, ShortcutEditor, editingSignal } from "./shortcut-editor.c";
import { reopen, toggleSession } from "./session";
import { editToolbar, ToolbarEditor, toolbarEditing } from "./toolbar-editor.c";
import { loadToolbar } from "./toolbar-state.c";
import { ActionManager, managingSignal, manage } from "./actions-ui.c";
import { actionSignal, loadActions } from "./actions.c";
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
  DEFAULT_ZOOM,
  ZOOM_LEVELS,
  setViewMode,
  toggleHidden,
  changeZoom
} from "./store";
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
export const placeSize = signal(24);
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
    embeddedPreview: embeddedPreview(),
    explainTemplates,
    editingShortcuts: editingSignal(),
    toolbarEditing: toolbarEditing(),
    managing,
    copyModes,
    intermediateModes,
    dateStyles,
    zoomDefaults: DEFAULT_ZOOM,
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
    active,
    tabs,
    activePane,
    split,
    activatePane,
    orderResults,
    reload,
    hiddenNames,
    isHidden,
    loadActions,
    actions: actionSignal(),
    loadShortcuts,
    loadToolbar,
    read: (key: string, fallback: string) => readData("explorer", key, fallback),
    write: (key: string, text: string) => writeData("explorer", key, text)
  };
}

export function loadPreferences(): void {
  core.loadPreferences(bindings());
}
// Embedded windows mount the shell before the first frame binds the store.
export function Preferences(): Element | null {
  return preferencesOpen.value ? core.Preferences() : null;
}
export {
  saveSplitRatio,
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
