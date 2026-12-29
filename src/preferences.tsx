import {
  intermediateMode,
  intermediateModes,
  copyMode,
  copyModes
} from "./copy-policy";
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
import {
  rememberSize,
  toggleSize,
  canFrame,
  clientFrame,
  toggleFrame
} from "./geometry";
import { desktopCapabilities } from "ziran/desktop/desktop";
import { visiblePlaces } from "./places";
import { loadShortcuts } from "./shortcuts";
import { beginShortcuts, ShortcutEditor, editingShortcuts } from "./shortcut-editor";
import { reopen, toggleSession } from "./session";
import { editToolbar, ToolbarEditor, toolbarEditing } from "./toolbar-editor";
import { loadToolbar } from "./toolbar";
import { ActionManager, managing, manage } from "./actions-ui";
import { actions, loadActions } from "./actions";
import { parseJson, readData, signal, writeData } from "ziran";
import type { Element } from "ziran";
import { Dialog, DialogBody, DialogActions } from "ziran/ui/dialog";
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
  modeIndex,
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
import type { SortMode, ViewMode } from "./model";

type View = {
  viewMode: ViewMode;
  sortMode: SortMode;
  sortReverse: boolean;
  showHidden: boolean;
  zoom: number;
  zoomLevels?: number[];
};
type Folder = { path: string; view: View };
type Settings = {
  binary: boolean;
  sensitive: boolean;
  date: number;
  customDate: string;
  serverThumbnails: boolean;
  thumbnails: boolean;
  thumbnailLimit: number;
  shortcutEmblems: boolean;
  emblems: boolean;
  highlights: boolean;
  reopen: boolean;
  stackPanes: boolean;
  fullTabPaths: boolean;
  middleClose: boolean;
  focusOpenedTabs: boolean;
  middleWindow: boolean;
  wheelZoomEnabled: boolean;
  wheelHistory: boolean;
  alwaysTabs: boolean;
  startSplit: boolean;
  preferTabs: boolean;
  fullTitle: boolean;
  titleSuffix: boolean;
  askScripts: boolean;
  concurrentCopies?: boolean;
  copyMode: number;
  intermediateMode: number;
  verifyCopies: boolean;
  includePermissionContents: boolean;
  verifyServerCopies: boolean;
  confirmClose: boolean;
  undoLimit: number;
  templatePageSize: number;
  compactChars: number;
  changeWindowIcon: boolean;
  smallToolbar: boolean;
  symbolicToolbar?: boolean;
  symbolicSidebar?: boolean;
  showDelete: boolean;
  folderCounts: boolean;
  serverFolderCounts: boolean;
  launcherNames: boolean;
  frameThumbnails: boolean;
  treeEmblems: boolean;
  treeLines: boolean;
  placeSize?: number;
  treeSize?: number;
  confirmTrash: boolean;
  recursive: boolean;
  recursiveServer: boolean;
  matchAccents?: boolean;
  matchCase?: boolean;
  singleClick: boolean;
  beside?: boolean;
  expandable?: boolean;
  hover?: number;
  foldersFirst: boolean;
  remember: boolean;
  defaultView?: ViewMode | "last";
  folders: Folder[];
  defaults: View;
  sidebar: boolean;
  menubar: boolean;
  statusbar: boolean;
  statusFields?: boolean[];
  places?: boolean[];
  automount?: boolean;
  volumeManager?: boolean;
  hiddenDevices?: string[];
  pathbar?: boolean;
  locationBar?: string;
  tree: boolean;
};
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
// Keep the two intermediate sizes supported by existing Explorer profiles.
const sidebarSizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 160, 192, 256, 512, 1024];
export const placeSize = signal(20);
export const treeSize = signal(16);
function nextSidebarSize(size: number): number {
  return sidebarSizes[(sidebarSizes.indexOf(size) + 1) % sidebarSizes.length];
}
export const stackPanes = signal(false);
export const fullTabPaths = signal(false);
export const middleClose = signal(true);

export const wheelZoomEnabled = signal(true);
export const wheelHistory = signal(false);
export function saveSplitRatio(): void {
  writeData("explorer", "split-ratio", String(splitRatio.value));
}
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
const viewChoices: (ViewMode | "last")[] = ["last", "icons", "list", "compact"];
const viewNames = ["Last active view", "Icons", "Details", "Compact"];
const limit = 128;
let folders: Folder[] = [];
let defaults: View;
let lastTab = "";
let lastPath = "";
let previous: View;
let chrome = "";

function snapshot(tab: View): View {
  const levels = [6, 6, 6];
  const saved = tab.zoomLevels;
  if (Array.isArray(saved) && saved.length === 3) {
    for (let i = 0; i < 3; i++) {
      const level = saved[i];
      if (
        typeof level === "number" &&
        level >= 0 &&
        level < ZOOM_LEVELS.length &&
        Math.floor(level) === level
      )
        levels[i] = level;
    }
  }
  levels[modeIndex(tab.viewMode)] = tab.zoom;
  return {
    viewMode: tab.viewMode,
    sortMode: tab.sortMode,
    sortReverse: tab.sortReverse,
    showHidden: tab.showHidden,
    zoomLevels: levels,
    zoom: tab.zoom
  };
}
function valid(view: View): boolean {
  return (
    !!view &&
    (view.viewMode === "list" ||
      view.viewMode === "compact" ||
      view.viewMode === "icons") &&
    (view.sortMode === "name" ||
      view.sortMode === "type" ||
      view.sortMode === "modified" ||
      view.sortMode === "deleted" ||
      view.sortMode === "created" ||
      view.sortMode === "accessed" ||
      view.sortMode === "changed" ||
      view.sortMode === "extension" ||
      view.sortMode === "permissions" ||
      view.sortMode === "owner" ||
      view.sortMode === "group" ||
      view.sortMode === "links" ||
      view.sortMode === "location" ||
      view.sortMode === "original" ||
      view.sortMode === "size") &&
    typeof view.sortReverse === "boolean" &&
    typeof view.showHidden === "boolean" &&
    typeof view.zoom === "number" &&
    view.zoom >= 0 &&
    view.zoom < ZOOM_LEVELS.length &&
    Math.floor(view.zoom) === view.zoom
  );
}
function chromeKey(): string {
  return (
    "" +
    sidebarVisible.value +
    menubarVisible.value +
    statusbarVisible.value +
    visiblePlaces.value.join("") +
    JSON.stringify(hiddenDevices.value) +
    statusFields.value.join("") +
    locationBar.value +
    treeVisible.value +
    includeSubfolders.value +
    includeServerSubfolders.value +
    matchAccents.value +
    matchCase.value
  );
}
function save(): void {
  const settings: Settings = {
    binary: binarySizes.value,
    sensitive: caseSensitive.value,
    date: dateFormat.value,
    customDate: customDate.value,
    serverThumbnails: serverThumbnails.value,
    thumbnails: thumbnails.value,
    thumbnailLimit: thumbnailLimit.value,
    shortcutEmblems: shortcutEmblems.value,
    emblems: showEmblems.value,
    highlights: showHighlights.value,
    reopen: reopen.value,
    stackPanes: stackPanes.value,
    fullTabPaths: fullTabPaths.value,
    middleClose: middleClose.value,
    focusOpenedTabs: focusOpenedTabs.value,
    middleWindow: middleWindow.value,
    wheelZoomEnabled: wheelZoomEnabled.value,
    wheelHistory: wheelHistory.value,
    alwaysTabs: alwaysTabs.value,
    startSplit: startSplit.value,
    preferTabs: preferTabs.value,
    fullTitle: fullTitle.value,
    titleSuffix: titleSuffix.value,
    askScripts: askScripts.value,
    copyMode: copyMode.value,
    intermediateMode: intermediateMode.value,
    verifyCopies: verifyCopies.value,
    includePermissionContents: includePermissionContents.value,
    verifyServerCopies: verifyServerCopies.value,
    confirmClose: confirmClose.value,
    undoLimit: undoLimit.value,
    templatePageSize: templatePageSize.value,
    compactChars: compactChars.value,
    changeWindowIcon: changeWindowIcon.value,
    smallToolbar: smallToolbar.value,
    symbolicToolbar: symbolicToolbar.value,
    symbolicSidebar: symbolicSidebar.value,
    showDelete: showDelete.value,
    folderCounts: folderCounts.value,
    serverFolderCounts: serverFolderCounts.value,
    launcherNames: launcherNames.value,
    frameThumbnails: frameThumbnails.value,
    treeEmblems: treeEmblems.value,
    treeLines: treeLines.value,
    placeSize: placeSize.value,
    treeSize: treeSize.value,
    confirmTrash: confirmTrash.value,
    recursive: includeSubfolders.value,
    recursiveServer: includeServerSubfolders.value,
    matchCase: matchCase.value,
    matchAccents: matchAccents.value,
    singleClick: singleClick.value,
    beside: beside.value,
    expandable: expandable.value,
    hover: hoverDelay.value,
    foldersFirst: foldersFirst.value,
    remember: remember.value,
    defaultView: defaultView.value,
    folders,
    defaults,
    sidebar: sidebarVisible.value,
    menubar: menubarVisible.value,
    statusbar: statusbarVisible.value,
    statusFields: statusFields.value,
    places: visiblePlaces.value,
    automount: automount.value,
    volumeManager: volumeManager.value,
    hiddenDevices: savedDeviceKeys(hiddenDevices.value),
    locationBar: locationBar.value,
    tree: treeVisible.value
  };
  writeData("explorer", "preferences", JSON.stringify(settings));
  chrome = chromeKey();
}
export function loadPreferences(): void {
  loadActions();
  loadShortcuts(actions.value);
  loadToolbar();
  defaults = snapshot(currentTab());
  const ratio = Number(readData("explorer", "split-ratio", "50"));
  if (ratio >= 25 && ratio <= 75) splitRatio.value = Math.floor(ratio);
  const parsed = parseJson(readData("explorer", "preferences", "{}"));
  if (parsed.ok && parsed.value && typeof parsed.value === "object") {
    const saved = parsed.value as Partial<Settings>;
    if (saved.defaults && valid(saved.defaults)) defaults = snapshot(saved.defaults);
    binarySizes.value = saved.binary === true;
    caseSensitive.value = saved.sensitive === true;
    dateFormat.value =
      typeof saved.date === "number" &&
      saved.date >= 0 &&
      saved.date < dateStyles.length &&
      Math.floor(saved.date) === saved.date
        ? saved.date
        : 0;
    if (typeof saved.customDate === "string" && saved.customDate.length <= 128)
      customDate.value = saved.customDate;
    serverThumbnails.value = saved.serverThumbnails === true;
    thumbnails.value = saved.thumbnails !== false;
    const limitMiB = saved.thumbnailLimit;
    thumbnailLimit.value =
      limitMiB === 1 || limitMiB === 4 || limitMiB === 16 ? limitMiB : 32;
    shortcutEmblems.value = saved.shortcutEmblems !== false;
    showEmblems.value = saved.emblems !== false;
    showHighlights.value = saved.highlights !== false;
    reopen.value = saved.reopen === true;
    stackPanes.value = saved.stackPanes === true;
    fullTabPaths.value = saved.fullTabPaths === true;
    middleClose.value = saved.middleClose !== false;
    focusOpenedTabs.value = saved.focusOpenedTabs !== false;
    middleWindow.value = saved.middleWindow === true;
    wheelZoomEnabled.value = saved.wheelZoomEnabled !== false;
    wheelHistory.value = saved.wheelHistory === true;
    alwaysTabs.value = saved.alwaysTabs === true;
    startSplit.value = saved.startSplit === true;
    preferTabs.value = saved.preferTabs === true;
    fullTitle.value = saved.fullTitle === true;
    titleSuffix.value = saved.titleSuffix !== false;
    askScripts.value = saved.askScripts === true;
    const intermediate = saved.intermediateMode;
    intermediateMode.value =
      intermediate === 1 || intermediate === 2 ? intermediate : 0;
    const mode = saved.copyMode;
    copyMode.value =
      mode === 0 || mode === 1 || mode === 2 || mode === 3 || mode === 4
        ? mode
        : saved.concurrentCopies === true
          ? 1
          : 0;
    verifyCopies.value = saved.verifyCopies === true;
    includePermissionContents.value = saved.includePermissionContents === true;
    verifyServerCopies.value = saved.verifyServerCopies === true;
    const page = saved.templatePageSize;
    templatePageSize.value = page === 20 || page === 100 || page === 200 ? page : 50;
    const chars = saved.compactChars;
    compactChars.value = chars === 12 || chars === 32 || chars === 48 ? chars : 20;
    treeEmblems.value = saved.treeEmblems !== false;
    treeLines.value = saved.treeLines === true;
    if (typeof saved.placeSize === "number" && sidebarSizes.indexOf(saved.placeSize) >= 0)
      placeSize.value = saved.placeSize;
    if (typeof saved.treeSize === "number" && sidebarSizes.indexOf(saved.treeSize) >= 0)
      treeSize.value = saved.treeSize;
    changeWindowIcon.value = saved.changeWindowIcon !== false;
    smallToolbar.value = saved.smallToolbar === true;
    const themeIcons = desktopCapabilities().icons;
    symbolicToolbar.value = themeIcons && saved.symbolicToolbar === true;
    symbolicSidebar.value = themeIcons && saved.symbolicSidebar === true;
    showDelete.value = saved.showDelete !== false;
    folderCounts.value = saved.folderCounts === true;
    serverFolderCounts.value = saved.serverFolderCounts === true;
    launcherNames.value = saved.launcherNames !== false;
    frameThumbnails.value = saved.frameThumbnails === true;
    confirmClose.value = saved.confirmClose === true;
    if (typeof saved.undoLimit === "number") setUndoLimit(saved.undoLimit);
    confirmTrash.value = saved.confirmTrash === true;
    includeSubfolders.value = saved.recursive !== false;
    includeServerSubfolders.value =
      typeof saved.recursiveServer === "boolean"
        ? saved.recursiveServer
        : includeSubfolders.value;
    matchCase.value = saved.matchCase === true;
    matchAccents.value = saved.matchAccents === true;
    singleClick.value = saved.singleClick === true;
    beside.value = saved.beside === true;
    expandable.value = saved.expandable !== false;
    hoverDelay.value =
      saved.hover === 250
        ? 250
        : saved.hover === 500
          ? 500
          : saved.hover === 1000
            ? 1000
            : 0;
    foldersFirst.value = saved.foldersFirst !== false;
    remember.value = saved.remember !== false;
    const preferred = saved.defaultView;
    defaultView.value =
      preferred === "icons" || preferred === "list" || preferred === "compact"
        ? preferred
        : "last";
    sidebarVisible.value = saved.sidebar !== false;
    menubarVisible.value = saved.menubar !== false;
    statusbarVisible.value = saved.statusbar !== false;
    automount.value = saved.automount === true;
    volumeManager.value = !automount.value && saved.volumeManager === true;
    if (Array.isArray(saved.hiddenDevices))
      hiddenDevices.value = savedDeviceKeys(saved.hiddenDevices);
    const places = saved.places;
    if (Array.isArray(places))
      visiblePlaces.value = visiblePlaces.value.map((_, i) => places[i] !== false);
    const fields = saved.statusFields;
    if (Array.isArray(fields))
      statusFields.value = statusFields.value.map((value, i) =>
        typeof fields[i] === "boolean" ? fields[i] : value
      );
    const bar = saved.locationBar;
    if (bar === "hidden") locationBar.value = "hidden";
    else if (bar === "buttons" || (bar === undefined && saved.pathbar === true))
      locationBar.value = "buttons";
    else locationBar.value = "entry";
    treeVisible.value = saved.tree === true;
    if (Array.isArray(saved.folders)) {
      for (let i = 0; i < saved.folders.length && i < limit; i++) {
        const item = saved.folders[i];
        if (
          item &&
          typeof item.path === "string" &&
          item.path.charAt(0) === "/" &&
          valid(item.view)
        )
          folders.push({ path: item.path, view: snapshot(item.view) });
      }
    }
  }
  chrome = chromeKey();
  restore(currentTab(), true);
}
function restore(tab: Tab, boot: boolean): boolean {
  lastTab = tab.id;
  lastPath = tab.cwd;
  let view = defaults;
  // New tabs inherit the source tab's layout. A fixed default applies when
  // opening a window or a folder that has no saved settings of its own.
  const live = !boot && !remember.value;
  const mode = live ? tab.viewMode : defaultView.value;
  if (mode !== "last" && mode !== view.viewMode && view.zoomLevels) {
    view = { ...view, viewMode: mode, zoom: view.zoomLevels[modeIndex(mode)] };
    if (live) {
      defaults = view;
      save();
    }
  }
  if (remember.value) {
    for (let i = 0; i < folders.length; i++)
      if (folders[i].path === tab.cwd) {
        view = folders[i].view;
        break;
      }
  }
  if (!view.showHidden && tab.showHidden) {
    const names = tab.cwd.startsWith("/") ? hiddenNames(tab.cwd) : undefined;
    for (let i = 0; i < tab.entries.length; i++) {
      if (
        tab.selected[i] &&
        isHidden(tab.entries[i].name, tab.entries[i].kind === "file", names)
      ) {
        view = { ...view, showHidden: true };
        break;
      }
    }
  }
  previous = view;
  const refresh =
    tab.sortMode !== view.sortMode ||
    tab.sortReverse !== view.sortReverse ||
    tab.showHidden !== view.showHidden;
  if (
    !refresh &&
    tab.viewMode === view.viewMode &&
    tab.zoom === view.zoom &&
    view.zoomLevels &&
    view.zoomLevels.every((level, i) => level === tab.zoomLevels[i])
  )
    return false;
  const list = tabs.value.map((item) => item);
  list[active.value] = { ...tab, ...view };
  tabs.value = list;
  if (view.viewMode !== "list" && tab.branches?.length) setViewMode(view.viewMode);
  if (refresh && !boot) reload();
  return true;
}
// Observe changes from menus, shortcuts and header clicks alike. Never reopen
// a live search, or serialize a directory cursor, history or selected paths.
export function tickPreferences(): boolean {
  if (chromeKey() !== chrome) save();
  const tab = currentTab();
  if (tab.searching) return false;
  if (tab.id !== lastTab || tab.cwd !== lastPath) return restore(tab, false);
  if (
    previous.viewMode === tab.viewMode &&
    previous.sortMode === tab.sortMode &&
    previous.showHidden === tab.showHidden &&
    previous.sortReverse === tab.sortReverse &&
    previous.zoom === tab.zoom
  )
    return false;
  previous = snapshot(tab);
  if (remember.value) {
    const next: Folder[] = [{ path: tab.cwd, view: previous }];
    for (let i = 0; i < folders.length && next.length < limit; i++)
      if (folders[i].path !== tab.cwd) next.push(folders[i]);
    folders = next;
  } else defaults = previous;
  save();
  return false;
}
export function hasFolderSettings(): boolean {
  const tab = currentTab();
  return (
    remember.value && !tab.searching && folders.some((item) => item.path === tab.cwd)
  );
}
export function clearFolderSettings(): void {
  if (!hasFolderSettings()) return;
  const tab = currentTab();
  folders = folders.filter((item) => item.path !== tab.cwd);
  restore(tab, false);
  save();
}
export function openShortcuts(): void {
  openPreferences();
  beginShortcuts();
}
export function openToolbar(): void {
  managing.value = false;
  editToolbar(symbolicToolbar.value);
  preferencesOpen.value = true;
}
export function openActions(): void {
  toolbarEditing.value = false;
  manage();
  preferencesOpen.value = true;
}
const category = signal("Windows");
export function openPreferences(): void {
  category.value = "Windows";
  toolbarEditing.value = false;
  managing.value = false;
  preferencesOpen.value = true;
}
function closePreferences(): void {
  toolbarEditing.value = false;
  managing.value = false;
  editingShortcuts.value = false;
  preferencesOpen.value = false;
  focusFiles();
}
function toggleFoldersFirst(): void {
  foldersFirst.value = !foldersFirst.value;
  reorderPanes();
}
export function toggleExpandable(): void {
  expandable.value = !expandable.value;
  reorderPanes();
}
export function toggleHighlights(): void {
  showHighlights.value = !showHighlights.value;
  save();
}
function reorderPanes(): void {
  // Reorder snapshots in place without replacing directory or search cursors.
  const pane = activePane.value;
  tabs.value = tabs.value.map((tab) => orderResults(tab));
  if (split.value) {
    activatePane(1 - pane);
    tabs.value = tabs.value.map((tab) => orderResults(tab));
    activatePane(pane);
  }
  save();
}

export function Preferences(): Element {
  if (editingShortcuts.value) return <ShortcutEditor close={closePreferences} />;
  if (toolbarEditing.value)
    return (
      <ToolbarEditor
        close={closePreferences}
        saveIcons={(symbolic) => {
          symbolicToolbar.value = symbolic;
          save();
        }}
      />
    );
  if (managing.value) return <ActionManager close={closePreferences} />;
  const tab = currentTab();
  return (
    <Dialog
      id="explorer-preferences"
      open={() => preferencesOpen.value}
      label={() => "Preferences"}
      width={() => 510}
      onCancel={closePreferences}
      scrollable={true}
    >
      <DialogBody>
        <h2 className="explorer-modal-title">Preferences</h2>
        <div
          className="explorer-pref-tabs"
          role="group"
          aria-label="Preference categories"
        >
          <button
            aria-pressed={category.value === "Windows"}
            onClick={() => {
              category.value = "Windows";
            }}
          >
            Windows
          </button>
          <button
            aria-pressed={category.value === "Views"}
            onClick={() => {
              category.value = "Views";
            }}
          >
            Views
          </button>
          <button
            aria-pressed={category.value === "Display"}
            onClick={() => {
              category.value = "Display";
            }}
          >
            Display
          </button>
          <button
            aria-pressed={category.value === "Behavior"}
            onClick={() => {
              category.value = "Behavior";
            }}
          >
            Behavior
          </button>
          <button
            aria-pressed={category.value === "Advanced"}
            onClick={() => {
              category.value = "Advanced";
            }}
          >
            Advanced
          </button>
        </div>
        <div
          className="explorer-pref-page"
          when={category.value === "Windows"}
          aria-label="Windows"
        >
          <button
            aria-pressed={reopen.value}
            onClick={() => {
              toggleSession();
              save();
            }}
          >
            {reopen.value ? "✓ " : ""}Reopen folder tabs and split panes
          </button>
          <button
            when={canFrame.value}
            aria-pressed={clientFrame.value}
            onClick={toggleFrame}
          >
            {clientFrame.value ? "✓ " : ""}Use Explorer title bar
          </button>
          <button aria-pressed={rememberSize.value} onClick={toggleSize}>
            {rememberSize.value ? "✓ " : ""}Remember window size
          </button>
          <button
            aria-pressed={fullTitle.value}
            onClick={() => {
              fullTitle.value = !fullTitle.value;
              save();
            }}
          >
            {fullTitle.value ? "✓ " : ""}Show full local path in the window title
          </button>
          <button
            aria-pressed={titleSuffix.value}
            onClick={() => {
              titleSuffix.value = !titleSuffix.value;
              save();
            }}
          >
            {titleSuffix.value ? "✓ " : ""}Include Explorer in the window title
          </button>
          <button
            aria-pressed={alwaysTabs.value}
            onClick={() => {
              alwaysTabs.value = !alwaysTabs.value;
              save();
            }}
          >
            {alwaysTabs.value ? "✓ " : ""}Always show the tab bar
          </button>
          <button
            aria-pressed={startSplit.value}
            onClick={() => {
              startSplit.value = !startSplit.value;
              save();
            }}
          >
            {startSplit.value ? "✓ " : ""}Open new windows in split view
          </button>
          <button
            aria-pressed={stackPanes.value}
            onClick={() => {
              stackPanes.value = !stackPanes.value;
              save();
            }}
          >
            {stackPanes.value ? "✓ " : ""}Stack split panes vertically
          </button>

          <button
            aria-pressed={fullTabPaths.value}
            onClick={() => {
              fullTabPaths.value = !fullTabPaths.value;
              save();
            }}
          >
            {fullTabPaths.value ? "✓ " : ""}Show full paths in folder tabs
          </button>

          <button
            when={desktopCapabilities().windowGroup}
            aria-pressed={preferTabs.value}
            onClick={() => {
              preferTabs.value = !preferTabs.value;
              save();
            }}
          >
            {preferTabs.value ? "✓ " : ""}Open new launches in tabs
          </button>
          <button
            aria-pressed={confirmClose.value}
            onClick={() => {
              confirmClose.value = !confirmClose.value;
              save();
            }}
          >
            {confirmClose.value ? "✓ " : ""}Confirm before closing a window with
            multiple tabs
          </button>
        </div>
        <div
          className="explorer-pref-page"
          when={category.value === "Views"}
          aria-label="Views"
        >
          <div className="explorer-dialog-actions">
            <button
              aria-pressed={tab.viewMode === "icons"}
              onClick={() => setViewMode("icons")}
            >
              Icons
            </button>
            <button
              aria-pressed={tab.viewMode === "list"}
              onClick={() => setViewMode("list")}
            >
              Details
            </button>
            <button
              aria-pressed={tab.viewMode === "compact"}
              onClick={() => setViewMode("compact")}
            >
              Compact
            </button>
          </div>
          <div className="explorer-dialog-actions">
            <button
              aria-label="Zoom out"
              disabled={tab.zoom === 0}
              onClick={() => changeZoom(-1)}
            >
              −
            </button>
            <button onClick={() => changeZoom(0)}>Reset zoom</button>
            <button
              aria-label="Zoom in"
              disabled={tab.zoom === ZOOM_LEVELS.length - 1}
              onClick={() => changeZoom(1)}
            >
              +
            </button>
          </div>
          <button
            disabled={tab.searching}
            aria-pressed={tab.showHidden}
            onClick={toggleHidden}
          >
            {tab.showHidden ? "✓ " : ""}Show hidden files
          </button>
          <button aria-pressed={foldersFirst.value} onClick={toggleFoldersFirst}>
            {foldersFirst.value ? "✓ " : ""}Sort folders before files
          </button>
          <button
            aria-pressed={caseSensitive.value}
            onClick={() => {
              caseSensitive.value = !caseSensitive.value;
              reorderPanes();
            }}
          >
            {caseSensitive.value ? "✓ " : ""}Sort names case-sensitively
          </button>
          <button
            aria-pressed={remember.value}
            onClick={() => {
              remember.value = !remember.value;
              if (!remember.value) defaults = snapshot(currentTab());
              save();
            }}
          >
            {remember.value ? "✓ " : ""}Remember view settings for each folder
          </button>
          <button
            onClick={() => {
              const index = viewChoices.indexOf(defaultView.value);
              defaultView.value = viewChoices[(index + 1) % viewChoices.length];
              if (!remember.value) defaults = snapshot(currentTab());
              save();
            }}
          >
            Default view · {defaultView.value === "last" && remember.value
              ? "Saved default for new folders"
              : viewNames[viewChoices.indexOf(defaultView.value)]}
          </button>
          <button
            disabled={!remember.value}
            onClick={() => {
              defaults = snapshot(currentTab());
              defaultView.value = "last";
              save();
            }}
          >
            Use this view for new folders
          </button>
          <button
            onClick={() => {
              folders = [];
              save();
              if (!currentTab().searching) restore(currentTab(), false);
            }}
          >
            Clear saved folder views
          </button>
        </div>
        <div
          className="explorer-pref-page"
          when={category.value === "Display"}
          aria-label="Display"
        >
          <button
            onClick={() => {
              dateFormat.value = (dateFormat.value + 1) % dateStyles.length;
              save();
            }}
          >
            Date format · {dateStyles[dateFormat.value]}
          </button>
          <input
            when={dateFormat.value === 3 || dateFormat.value === 8}
            aria-label="Custom date format"
            value={customDate.value}
            placeholder="%Y-%m-%d %H:%M:%S"
            onInput={(pattern) => {
              customDate.value = pattern.slice(0, 128);
              save();
            }}
          />
          <p
            when={dateFormat.value === 3 || dateFormat.value === 8}
            className="explorer-modal-line"
          >
            %Y year · %m month · %d day · %H hour · %M minute · %S second
          </p>
          <button
            aria-pressed={symbolicSidebar.value}
            disabled={!desktopCapabilities().icons}
            onClick={() => {
              symbolicSidebar.value = !symbolicSidebar.value;
              save();
            }}
          >
            {symbolicSidebar.value ? "✓ " : ""}Use symbolic icons in the sidebar
          </button>
          <button
            aria-pressed={beside.value}
            onClick={() => {
              beside.value = !beside.value;
              save();
            }}
          >
            {beside.value ? "✓ " : ""}Show text beside icons
          </button>
          <button aria-pressed={expandable.value} onClick={toggleExpandable}>
            {expandable.value ? "✓ " : ""}Expandable folders in Details view
          </button>
          <button
            aria-pressed={folderCounts.value}
            onClick={() => {
              folderCounts.value = !folderCounts.value;
              save();
            }}
          >
            {folderCounts.value ? "✓ " : ""}Show folder item counts in Details
          </button>
          <button
            aria-pressed={serverFolderCounts.value}
            onClick={() => {
              serverFolderCounts.value = !serverFolderCounts.value;
              save();
            }}
          >
            {serverFolderCounts.value ? "✓ " : ""}Count folder items on mounted servers
          </button>
          <button
            aria-pressed={launcherNames.value}
            onClick={() => {
              launcherNames.value = !launcherNames.value;
              save();
            }}
          >
            {launcherNames.value ? "✓ " : ""}Show application names for desktop
            launchers
          </button>
          <button
            onClick={() => {
              placeSize.value = nextSidebarSize(placeSize.value);
              save();
            }}
          >
            Places icons · {placeSize.value} px
          </button>
          <button
            onClick={() => {
              treeSize.value = nextSidebarSize(treeSize.value);
              save();
            }}
          >
            Folder tree icons · {treeSize.value} px
          </button>
          <button
            aria-pressed={treeLines.value}
            onClick={() => {
              treeLines.value = !treeLines.value;
              save();
            }}
          >
            {treeLines.value ? "✓ " : ""}Show folder tree lines
          </button>
          <button
            onClick={() => {
              const chars = compactChars.value;
              compactChars.value =
                chars === 12 ? 20 : chars === 20 ? 32 : chars === 32 ? 48 : 12;
              save();
            }}
          >
            Compact labels · {compactChars.value} characters
          </button>
          <button aria-pressed={embeddedPreview.value} onClick={togglePlacement}>
            {embeddedPreview.value ? "✓ " : ""}Embed preview in the sidebar
          </button>
          <button
            aria-pressed={thumbnails.value}
            onClick={() => {
              thumbnails.value = !thumbnails.value;
              save();
            }}
          >
            {thumbnails.value ? "✓ " : ""}Show image thumbnails
          </button>
          <button
            disabled={!thumbnails.value}
            aria-pressed={serverThumbnails.value}
            onClick={() => {
              serverThumbnails.value = !serverThumbnails.value;
              save();
            }}
          >
            {serverThumbnails.value ? "✓ " : ""}Fetch thumbnails from mounted servers
          </button>
          <button
            disabled={!thumbnails.value}
            onClick={() => {
              const size = thumbnailLimit.value;
              thumbnailLimit.value = size === 32 ? 1 : size === 16 ? 32 : size * 4;
              save();
            }}
          >
            Maximum thumbnail file size · {thumbnailLimit.value} MiB
          </button>
          <button
            disabled={!thumbnails.value}
            aria-pressed={frameThumbnails.value}
            onClick={() => {
              frameThumbnails.value = !frameThumbnails.value;
              save();
            }}
          >
            {frameThumbnails.value ? "✓ " : ""}Draw frames around thumbnails
          </button>
          <button
            aria-pressed={showEmblems.value}
            onClick={() => {
              showEmblems.value = !showEmblems.value;
              save();
            }}
          >
            {showEmblems.value ? "✓ " : ""}Show emblems
          </button>
          <button
            aria-pressed={shortcutEmblems.value}
            onClick={() => {
              shortcutEmblems.value = !shortcutEmblems.value;
              save();
            }}
          >
            {shortcutEmblems.value ? "✓ " : ""}Show emblems in Places and bookmarks
          </button>
          <button
            aria-pressed={treeEmblems.value}
            onClick={() => {
              treeEmblems.value = !treeEmblems.value;
              save();
            }}
          >
            {treeEmblems.value ? "✓ " : ""}Show emblems in the folder tree
          </button>
          <button aria-pressed={showHighlights.value} onClick={toggleHighlights}>
            {showHighlights.value ? "✓ " : ""}Show file highlighting
          </button>
          <button
            aria-pressed={binarySizes.value}
            onClick={() => {
              binarySizes.value = !binarySizes.value;
              save();
            }}
          >
            {binarySizes.value ? "✓ " : ""}Show sizes in binary units (KiB, MiB)
          </button>
        </div>
        <div
          className="explorer-pref-page"
          when={category.value === "Behavior"}
          aria-label="Behavior"
        >
          <button
            aria-pressed={singleClick.value}
            onClick={() => {
              singleClick.value = !singleClick.value;
              save();
            }}
          >
            {singleClick.value ? "✓ " : ""}Open items with a single click
          </button>
          <button
            when={singleClick.value}
            onClick={() => {
              const delay = hoverDelay.value;
              hoverDelay.value =
                delay === 0 ? 250 : delay === 250 ? 500 : delay === 500 ? 1000 : 0;
              save();
            }}
          >
            Select on hover · {hoverDelay.value ? hoverDelay.value + " ms" : "Off"}
          </button>
          <button
            aria-pressed={middleClose.value}
            onClick={() => {
              middleClose.value = !middleClose.value;
              save();
            }}
          >
            {middleClose.value ? "✓ " : ""}Close tabs with middle-click
          </button>

          <button
            aria-pressed={focusOpenedTabs.value}
            onClick={() => {
              focusOpenedTabs.value = !focusOpenedTabs.value;
              save();
            }}
          >
            {focusOpenedTabs.value ? "✓ " : ""}Switch to newly opened folder tabs
          </button>

          <button
            aria-pressed={middleWindow.value}
            onClick={() => {
              middleWindow.value = !middleWindow.value;
              save();
            }}
          >
            {middleWindow.value ? "✓ " : ""}Middle-click opens folders in new windows
          </button>

          <button
            aria-pressed={wheelZoomEnabled.value}
            onClick={() => {
              wheelZoomEnabled.value = !wheelZoomEnabled.value;
              save();
            }}
          >
            {wheelZoomEnabled.value ? "✓ " : ""}Zoom with Ctrl and the scroll wheel
          </button>

          <button
            aria-pressed={wheelHistory.value}
            onClick={() => {
              wheelHistory.value = !wheelHistory.value;
              save();
            }}
          >
            {wheelHistory.value ? "✓ " : ""}Navigate with horizontal scrolling
          </button>
        </div>
        <div
          className="explorer-pref-page"
          when={category.value === "Advanced"}
          aria-label="Advanced"
        >
          <button
            aria-pressed={askScripts.value}
            onClick={() => {
              askScripts.value = !askScripts.value;
              save();
            }}
          >
            {askScripts.value ? "✓ " : ""}Ask to run executable shell scripts when
            opened
          </button>
          <button
            aria-pressed={includeSubfolders.value}
            onClick={() => {
              includeSubfolders.value = !includeSubfolders.value;
              save();
            }}
          >
            {includeSubfolders.value ? "✓ " : ""}Search local subfolders
          </button>
          <button
            when={desktopCapabilities().network}
            aria-pressed={includeServerSubfolders.value}
            onClick={() => {
              includeServerSubfolders.value = !includeServerSubfolders.value;
              save();
            }}
          >
            {includeServerSubfolders.value ? "✓ " : ""}Search server subfolders
          </button>
          <button
            title="Direct copies can be visible before completion. Replacements always use intermediate files."
            onClick={() => {
              intermediateMode.value =
                (intermediateMode.value + 1) % intermediateModes.length;
              save();
            }}
          >
            Use intermediate files · {intermediateModes[intermediateMode.value]}
          </button>
          <button
            aria-pressed={verifyCopies.value}
            onClick={() => {
              verifyCopies.value = !verifyCopies.value;
              save();
            }}
          >
            {verifyCopies.value ? "✓ " : ""}Verify local copies before saving
          </button>
          <button
            when={desktopCapabilities().network}
            aria-pressed={verifyServerCopies.value}
            onClick={() => {
              verifyServerCopies.value = !verifyServerCopies.value;
              save();
            }}
          >
            {verifyServerCopies.value ? "✓ " : ""}Verify copies to and from servers
          </button>
          <button
            aria-pressed={includePermissionContents.value}
            onClick={() => {
              includePermissionContents.value = !includePermissionContents.value;
              save();
            }}
          >
            {includePermissionContents.value ? "✓ " : ""}Include contents by default
            when changing folder permissions
          </button>
          <button
            aria-pressed={showDelete.value}
            onClick={() => {
              showDelete.value = !showDelete.value;
              save();
            }}
          >
            {showDelete.value ? "✓ " : ""}Show Delete permanently in file menus
          </button>
          <button
            aria-pressed={confirmTrash.value}
            onClick={() => {
              confirmTrash.value = !confirmTrash.value;
              save();
            }}
          >
            {confirmTrash.value ? "✓ " : ""}Confirm before moving items to Trash
          </button>
          <button
            onClick={() => {
              setUndoLimit(undoLimit.value === 128 ? 16 : undoLimit.value * 2);
              save();
            }}
          >
            Undo history · {undoLimit.value} operations
          </button>
          <button
            onClick={() => {
              const size = templatePageSize.value;
              templatePageSize.value = size === 20 ? 50 : size === 200 ? 20 : size * 2;
              save();
            }}
          >
            Templates per page · {templatePageSize.value}
          </button>
          <button aria-pressed={explainTemplates.value} onClick={toggleTemplateHelp}>
            {explainTemplates.value ? "✓ " : ""}Explain the Templates folder when
            opening it
          </button>
          <button
            aria-pressed={changeWindowIcon.value}
            onClick={() => {
              changeWindowIcon.value = !changeWindowIcon.value;
              save();
            }}
          >
            {changeWindowIcon.value ? "✓ " : ""}Use the folder icon for the window
          </button>
          <button
            aria-pressed={smallToolbar.value}
            onClick={() => {
              smallToolbar.value = !smallToolbar.value;
              save();
            }}
          >
            {smallToolbar.value ? "✓ " : ""}Use small toolbar icons
          </button>
          <button
            onClick={() => {
              copyMode.value = (copyMode.value + 1) % copyModes.length;
              save();
            }}
          >
            Parallel copies · {copyModes[copyMode.value]}
          </button>
          {desktopCapabilities().devices ? (
            <button
              aria-pressed={automount.value}
              onClick={() => {
                toggleAutomount();
                save();
              }}
            >
              {automount.value ? "✓ " : ""}Automatically mount newly connected removable
              drives
            </button>
          ) : null}
          {desktopCapabilities().devices ? (
            <button
              aria-pressed={volumeManager.value}
              onClick={() => {
                toggleVolumeManager();
                save();
              }}
            >
              {volumeManager.value ? "✓ " : ""}Manage new devices and media with Xfce
            </button>
          ) : null}
          {desktopCapabilities().devices ? (
            <button onClick={configureVolumeManager}>
              Configure removable drives and media…
            </button>
          ) : null}
          <button onClick={openToolbar}>Configure toolbar…</button>
          <button onClick={openActions}>Configure custom actions…</button>
        </div>
      </DialogBody>
      <DialogActions>
        <button onClick={closePreferences}>Close</button>
      </DialogActions>
    </Dialog>
  );
}
