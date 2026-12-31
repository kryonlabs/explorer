import * as core from "./preferences-state.c";
const state = core.preferenceState();
export const compactChars = state.compactChars;
export const smallToolbar = state.smallToolbar;
export const symbolicToolbar = state.symbolicToolbar;
export const symbolicSidebar = state.symbolicSidebar;
export const showDelete = state.showDelete;
export const launcherNames = state.launcherNames;
export const folderCounts = state.folderCounts;
export const serverFolderCounts = state.serverFolderCounts;
export const frameThumbnails = state.frameThumbnails;
export const treeEmblems = state.treeEmblems;
export const treeLines = state.treeLines;
export const placeSize = state.placeSize;
export const treeSize = state.treeSize;
export const stackPanes = state.stackPanes;
export const fullTabPaths = state.fullTabPaths;
export const middleClose = state.middleClose;
export const wheelZoomEnabled = state.wheelZoomEnabled;
export const wheelHistory = state.wheelHistory;
export const confirmClose = state.confirmClose;
export const alwaysTabs = state.alwaysTabs;
export const startSplit = state.startSplit;
export const preferTabs = state.preferTabs;
export const fullTitle = state.fullTitle;
export const titleSuffix = state.titleSuffix;
export const preferencesOpen = state.preferencesOpen;
export const statusbarVisible = state.statusbarVisible;
export const singleClick = state.singleClick;
export const beside = state.beside;
export const hoverDelay = state.hoverDelay;
export const loadPreferences = core.initializePreferences;
export const Preferences = core.preferencesView;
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
