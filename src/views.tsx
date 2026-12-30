import { applicationMenu, openApplicationMenu, viewSwitcher } from "./application-menu";
import { typeaheadHint } from "./typeahead";
import { scrollTo } from "ziran/scroll/index";
import { placeIcon } from "./places";
import { imageDimensions } from "./artwork";
import { sidebarPicture, themePicture } from "./sidebar-icon";
import { displayedWidth } from "./geometry";
import { openHelp } from "./help";
import { closeWindows } from "./windows";
import { activePane, middleWindow } from "./navigation";
import { shortcutLabel } from "./shortcuts";
import {
  selectedLocations,
  remoteTrashAvailable,
  mountedListingMessage,
  remoteCommand,
  newFolderHere,
  newFileHere,
  pasteHere,
  serverSpace
} from "./network";
import { Network } from "./network-view";
import { openMarks, refreshBadges, shortcutBadge } from "./marks";
import { Computer } from "./computer";
import {
  COMPUTER,
  NETWORK,
  isNetwork,
  breadcrumbPaths,
  mountedParents,
  virtualName,
  RECENT,
  isRecent,
  makeDialog,
  openDialog,
  toggleMenubar,
  inspectFolder,
  sidebarFolderAction
} from "./store";
import { previewVisible, togglePreview } from "./preview-pane";
import { openItemLocation } from "./startup";
import { showExtensions, sendSelectedFoldersOrLinks } from "./extensions";
import { actionTool, toolbar } from "./toolbar";
import { actionMatches, folderActions } from "./actions";
import { actionSelection, runAction } from "./run-action";
import { clearLocation, locationKey, tickLocation, updateLocation } from "./location";
import { LocationList } from "./location-list";
import { renameSelected } from "./bulk";
import { showHighlights, parentPath } from "./model";
import {
  canRun,
  askRun,
  askDelete,
  entryPath,
  targets,
  expandable,
  changeZoom,
  ZOOM_LEVELS
} from "./store";
import {
  showDelete,
  toggleHighlights,
  toggleExpandable,
  smallToolbar,
  symbolicSidebar,
  symbolicToolbar,
  placeSize,
  treeSize,
  alwaysTabs,
  fullTabPaths,
  middleClose,
  openShortcuts,
  hasFolderSettings,
  clearFolderSettings,
  openActions,
  openPreferences,
  openToolbar,
  statusbarVisible
} from "./preferences";
import { bounds, focus, signal, viewport } from "ziran";
import { filesystem } from "ziran/namespace/filesystem";
import type { Element } from "ziran";
import { Menu } from "ziran/mui/menu";
import type { MenuItem } from "ziran/mui/menu";
import { Icon } from "ziran/icons/icon";
import { iconNamed } from "ziran/icons/catalog";
import {
  active,
  statusFields,
  toggleStatusField,
  sortCommand,
  desktopFolder,
  templateFolder,
  visitTemplates,
  activate,
  openSelectedFolders,
  addBookmarks,
  canImportBookmarks,
  importBookmarks,
  bookmarks,
  hiddenBookmarks,
  bookmarkLabel,
  canReopen,
  chooseTemplate,
  canOpenWindow,
  reopenTab,
  closeOtherTabs,
  copySelection,
  currentTab,
  editLocation,
  editingLocation,
  locationText,
  duplicateSelection,
  goBack,
  goForward,
  goHome,
  homeDirectory,
  goUp,
  invertSelection,
  menuIndex,
  menubarVisible,
  moveBookmark,
  navigateTracked,
  newTab,
  openBookmarkRename,
  openContextMenu,
  openPrompt,
  reload,
  removeBookmark,
  error,
  selectAll,
  clearSelection,
  selectTab,
  switchTab,
  moveTab,
  setMenuIndex,
  setViewMode,
  sidebarVisible,
  status,
  tabs,
  toggleHidden,
  toggleLocationBar,
  transferSelection,
  openInfo,
  locationBar
} from "./store";
import { PLACES, visiblePlaces } from "./places";
import { baseName } from "./model";
import { desktopCapabilities } from "ziran/desktop/desktop";
import {
  enterLocation,
  devices,
  deviceError,
  deviceBusy,
  cancelDevice,
  deviceMenu,
  deviceAction,
  ejectLabel,
  deviceKey,
  deviceVisible,
  toggleDevice,
  openDevice,
  connectServer,
  freeSpace,
  volumes
} from "./devices";
import { configureColumns } from "./columns";
import { FileList } from "./file-list";
import { DirectoryTree } from "./tree";
import {
  focusFiles,
  canDetach,
  detachTab,
  activatePane,
  closePaneTab,
  closeTabAt,
  moveTabToOtherPane,
  newWindow,
  otherPane,
  paneActive,
  paneTabs,
  paneTab,
  split,
  toggleSidePane,
  requestSplit,
  transferToOtherPane,
  treeVisible
} from "./navigation";
import { locationIcon, previewSelection, sidebarImage } from "./artwork";
import { canCopyFiles, canPasteFiles, hasTrash, hostLimitations } from "./capabilities";
import {
  busy,
  undoLabel,
  redoLabel,
  serverHistoryPending,
  cancelOperation,
  paused,
  progress,
  togglePause,
  secondProgress,
  queued,
  showOperations,
  undo,
  redo,
  makeLink,
  removeFromRecent,
  trashSelected,
  restoreToFolder,
  restoreSelected,
  showProperties,
  showTrash,
  emptyTrash,
  isTrash,
  isTrashPath,
  canChooseApplication,
  openWith,
  openTerminalHere
} from "./store";

// Chrome and file views: menubar, toolbar with location, places sidebar,
// tab strip, the three entry views and the status bar.

function sep(): MenuItem {
  const item: MenuItem = { id: "sep", label: "", kind: "separator" };
  return item;
}

function fileItems(): MenuItem[] {
  const tab = currentTab();
  const mounted = !!mountedParents[tab.cwd];
  const entries = mounted ? [] : targets();
  const noSelection = !mounted && tab.selected.indexOf(true) < 0;
  const permanent = isTrash() || (mounted && !remoteTrashAvailable(activePane.value));
  const opening: MenuItem[] = [
    { id: "open", accessKey: "O", label: shortcutLabel("Open", "Ctrl+O") },
    { id: "openTab", label: shortcutLabel("Open in new tab", "Ctrl+Shift+P") },
    {
      id: "openWindow",
      label: shortcutLabel("Open in new window", "Ctrl+Shift+O"),
      disabled: !desktopCapabilities().newWindow
    }
  ];
  if (
    tab.search?.remote ||
    (entries.length === 1 &&
      !isTrash() &&
      (tab.searching ||
        isRecent() ||
        parentPath(entryPath(tab, entries[0])) !== tab.cwd))
  )
    opening.push({
      id: "parent",
      accessKey: "L",
      label: "Open Item Location",
      disabled:
        mounted &&
        selectedLocations(tab, tab.search?.remote?.locations || []).length !== 1
    });
  if (!mounted && canRun(tab.focus))
    opening.push({ id: "run", label: "Run as program…" });
  if (mounted)
    opening.push({ id: "download", label: shortcutLabel("Download", "Ctrl+Shift+D") });
  return [
    {
      id: "newFolder",
      accessKey: "f",
      label: shortcutLabel("New folder", "Ctrl+Shift+N"),
      disabled: !!virtualName(currentTab().cwd) && !mountedParents[currentTab().cwd]
    },
    {
      id: "newFile",
      label: "New file",
      disabled: !!virtualName(currentTab().cwd) && !mountedParents[currentTab().cwd]
    },
    {
      id: "template",
      label: "Create from template…",
      disabled: isTrash() || busy.value || (!!virtualName(currentTab().cwd) && !mounted)
    },
    sep(),
    { id: "newTab", accessKey: "t", label: shortcutLabel("New tab", "Ctrl+T") },
    {
      id: "newWindow",
      accessKey: "w",
      label: shortcutLabel("New window", "Ctrl+N"),
      disabled: !canOpenWindow(currentTab().cwd)
    },
    {
      id: "reopen",
      label: shortcutLabel("Reopen closed tab", "Ctrl+Shift+T"),
      disabled: !canReopen()
    },
    { id: "detach", accessKey: "h", label: "Detach tab", disabled: !canDetach() },
    { id: "closeOthers", label: "Close other tabs", disabled: tabs.value.length < 2 },
    { id: "closeTab", accessKey: "b", label: shortcutLabel("Close tab", "Ctrl+W") },
    {
      id: "closeWindow",
      accessKey: "C",
      label: shortcutLabel("Close window", "Ctrl+Q")
    },
    {
      id: "closeWindows",
      accessKey: "a",
      label: shortcutLabel("Close all windows", "Ctrl+Shift+W"),
      disabled: !desktopCapabilities().windowGroup
    },
    sep(),
    ...opening,
    sep(),
    { id: "rename", label: shortcutLabel("Rename", "F2") },
    { id: "bulk", label: "Bulk Rename…", disabled: isTrash() || busy.value },
    {
      id: permanent ? "delete" : "moveToTrash",
      label: shortcutLabel(
        permanent ? "Delete permanently…" : "Move to Trash",
        "Delete"
      ),
      disabled: noSelection || (!mounted && !hasTrash())
    },
    ...(isRecent()
      ? [
          {
            id: "removeRecent",
            label: "Remove from Recent",
            disabled: noSelection || busy.value
          }
        ]
      : []),
    ...(!permanent && (showDelete.value || (!mounted && !hasTrash()))
      ? [
          {
            id: "delete",
            label: shortcutLabel("Delete permanently…", "Shift+Delete"),
            disabled: noSelection
          }
        ]
      : []),
    { id: "restore", label: "Restore", disabled: !isTrash() || !hasTrash() },
    {
      id: "restoreShow",
      label: "Restore and Show",
      disabled: !isTrash() || !hasTrash()
    },
    {
      id: "restoreTo",
      label: "Restore to Folder…",
      disabled: !isTrash() || !hasTrash() || busy.value
    },
    { id: "emptyTrash", label: "Empty Trash…", disabled: !isTrash() || !hasTrash() },
    {
      id: "defaultApp",
      label: "Set default application…",
      disabled: !canChooseApplication()
    },
    {
      id: "openWith",
      label: "Open with…",
      disabled: !canChooseApplication()
    },
    {
      id: "terminal",
      label: shortcutLabel("Open Terminal here", "F4"),
      disabled: !desktopCapabilities().terminal
    },
    sep(),
    { id: "marks", label: "Emblems and highlighting…" },
    {
      id: "properties",
      accessKey: "P",
      label: shortcutLabel("Properties", "Alt+Enter")
    },
    { id: "preview", label: shortcutLabel("Preview", "Ctrl+P") },
    ...(entries.length &&
    !isTrash() &&
    !busy.value &&
    !entries.some((entry) => entry.kind !== "dir")
      ? [{ id: "sendShortcuts", label: "Add folders to Shortcuts" }]
      : []),
    ...(entries.length && !isTrash() && !busy.value && desktopFolder
      ? [{ id: "sendDesktop", label: "Create links on Desktop" }]
      : []),
    { id: "sendTo", label: "Send To…", disabled: isTrash() || busy.value },
    {
      id: "renamers",
      label: "Rename with Extension…",
      disabled: !desktopCapabilities().extensions || isTrash() || busy.value
    }
  ];
}

function editItems(): MenuItem[] {
  const mounted = !!mountedParents[currentTab().cwd];
  const localTarget = !busy.value && !isTrash() && !mounted && targets().length > 0;
  return [
    {
      id: "undo",
      accessKey: "U",
      label: shortcutLabel(undoLabel.value || "Undo", "Ctrl+Z"),
      disabled: !undoLabel.value || busy.value || serverHistoryPending.value
    },
    {
      id: "redo",
      accessKey: "o",
      label: shortcutLabel(redoLabel.value || "Redo", "Ctrl+Shift+Z"),
      disabled: !redoLabel.value || busy.value || serverHistoryPending.value
    },
    sep(),
    {
      id: "cut",
      accessKey: "t",
      label: shortcutLabel("Cut", "Ctrl+X"),
      disabled: !canCopyFiles()
    },
    {
      id: "copy",
      accessKey: "C",
      label: shortcutLabel("Copy", "Ctrl+C"),
      disabled: !canCopyFiles()
    },
    {
      id: "paste",
      accessKey: "P",
      label: shortcutLabel("Paste", "Ctrl+V"),
      disabled:
        (!!virtualName(currentTab().cwd) && !mountedParents[currentTab().cwd]) ||
        !canPasteFiles()
    },
    {
      id: "copyPane",
      label: "Copy to other pane",
      disabled: !split.value
    },
    {
      id: "moveFiles",
      label: "Move to other pane",
      disabled: !split.value
    },
    { id: "selectAll", accessKey: "a", label: shortcutLabel("Select all", "Ctrl+A") },
    {
      id: "unselect",
      accessKey: "n",
      label: shortcutLabel("Unselect all", "Ctrl+Shift+A")
    },
    { id: "duplicate", label: "Duplicate", disabled: !mounted && !localTarget },
    {
      id: "makeLink",
      accessKey: "k",
      label: "Make link",
      disabled: !mounted && (!localTarget || !desktopCapabilities().links)
    },
    sep(),
    {
      id: "pattern",
      accessKey: "b",
      label: shortcutLabel("Select by pattern", "Ctrl+S")
    },
    {
      id: "invert",
      accessKey: "I",
      label: shortcutLabel("Invert selection", "Ctrl+Shift+I")
    },
    {
      id: "actions",
      label: "Configure Custom Actions…",
      disabled: !desktopCapabilities().actions
    },
    {
      id: "extensionSettings",
      label: "Extension Settings…",
      disabled: !desktopCapabilities().extensions
    },
    { id: "shortcuts", label: "Keyboard shortcuts…" },
    { id: "preferences", accessKey: "e", label: "Preferences…" },
    { id: "operations", label: "File operations…" }
  ];
}

function viewModeItems(): MenuItem[] {
  const tab = currentTab();
  return [
    {
      id: "icons",
      accessKey: "I",
      kind: "radio",
      label: shortcutLabel("Icons", "Ctrl+1"),
      checked: tab.viewMode === "icons"
    },
    {
      id: "list",
      accessKey: "L",
      kind: "radio",
      label: shortcutLabel("Detailed List", "Ctrl+2"),
      checked: tab.viewMode === "list"
    },
    {
      id: "compact",
      accessKey: "C",
      kind: "radio",
      label: shortcutLabel("Compact List", "Ctrl+3"),
      checked: tab.viewMode === "compact"
    }
  ];
}

function viewItems(): MenuItem[] {
  const tab = currentTab();
  return [
    ...viewModeItems(),
    { id: "sort", label: "Sort by…" },
    { id: "clearView", label: "Reset folder view", disabled: !hasFolderSettings() },
    { id: "columns", label: "Configure columns…" },
    { id: "toolbar", accessKey: "t", label: "Configure toolbar…" },
    {
      id: "hidden",
      accessKey: "h",
      label: shortcutLabel("Show hidden files", "Ctrl+H"),
      checked: tab.showHidden
    },
    {
      id: "places",
      label: shortcutLabel("Places", "Ctrl+B"),
      checked: sidebarVisible.value && !treeVisible.value
    },
    {
      id: "previewPane",
      label: shortcutLabel("Preview pane", "F12"),
      checked: previewVisible.value
    },
    {
      id: "tree",
      label: shortcutLabel("Folder tree", "Ctrl+E"),
      checked: sidebarVisible.value && treeVisible.value
    },
    {
      id: "split",
      accessKey: "p",
      label: shortcutLabel("Split view", "F3"),
      checked: split.value
    },
    {
      id: "otherPane",
      label: shortcutLabel("Other pane", "F6"),
      disabled: !split.value
    },
    { id: "movePane", label: "Move tab to other pane", disabled: !split.value },
    sep(),
    { id: "reload", accessKey: "R", label: shortcutLabel("Reload", "F5") },
    {
      id: "zoomIn",
      label: shortcutLabel("Zoom in", "Ctrl+="),
      disabled: tab.zoom === ZOOM_LEVELS.length - 1
    },
    {
      id: "zoomOut",
      accessKey: "o",
      label: shortcutLabel("Zoom out", "Ctrl+-"),
      disabled: tab.zoom === 0
    },
    { id: "normal", accessKey: "z", label: shortcutLabel("Normal size", "Ctrl+0") },
    {
      id: "highlights",
      accessKey: "f",
      label: "Show file highlighting",
      checked: showHighlights.value
    },
    {
      id: "expandable",
      label: "Expandable folders in Details",
      checked: expandable.value
    },
    {
      id: "menubar",
      accessKey: "M",
      label: shortcutLabel("Menu bar", "Ctrl+M"),
      checked: menubarVisible.value
    },
    {
      id: "statusbar",
      accessKey: "a",
      label: "Status bar",
      checked: statusbarVisible.value
    },
    {
      id: "pathbar",
      label: "Pathbar buttons",
      checked: locationBar.value === "buttons"
    },
    { id: "entry", label: "Location entry", checked: locationBar.value === "entry" }
  ];
}

function goItems(): MenuItem[] {
  const tab = currentTab();
  return [
    {
      id: "back",
      accessKey: "B",
      label: shortcutLabel("Back", "Alt+ArrowLeft"),
      disabled: tab.back.length === 0
    },
    {
      id: "forward",
      accessKey: "F",
      label: shortcutLabel("Forward", "Alt+ArrowRight"),
      disabled: tab.forward.length === 0
    },
    { id: "parent", accessKey: "P", label: shortcutLabel("Parent", "Alt+ArrowUp") },
    { id: "home", accessKey: "H", label: shortcutLabel("Home", "Alt+Home") },
    { id: "desktop", label: "Desktop", disabled: !desktopFolder },
    { id: "templates", accessKey: "e", label: "Templates", disabled: !templateFolder },
    { id: "trash", accessKey: "T", label: "Trash", disabled: !hasTrash() },
    {
      id: "recent",
      accessKey: "R",
      label: "Recent",
      disabled: !desktopCapabilities().recent
    },
    {
      id: "network",
      accessKey: "N",
      label: "Browse Network",
      disabled: !desktopCapabilities().network
    },
    { id: "computer", accessKey: "C", label: "Computer" },
    { id: "fileSystem", accessKey: "i", label: "File System" },
    sep(),
    {
      id: "connect",
      label: "Connect to Server…",
      disabled: !desktopCapabilities().devices || deviceBusy.value
    },
    { id: "location", accessKey: "o", label: shortcutLabel("Location", "Ctrl+L") },
    { id: "search", accessKey: "S", label: shortcutLabel("Search", "Ctrl+F") },
    sep(),
    {
      id: "previousTab",
      label: shortcutLabel("Previous tab", "Ctrl+Shift+Tab"),
      disabled: tabs.value.length < 2
    },
    {
      id: "nextTab",
      label: shortcutLabel("Next tab", "Ctrl+Tab"),
      disabled: tabs.value.length < 2
    }
  ];
}

function bookmarkItems(): MenuItem[] {
  const marks = bookmarks.value;
  const index = bookmarkIndexAtCurrent();
  const items: MenuItem[] = [];
  for (let i = 0; i < marks.length; i++) {
    items.push({ id: "bm" + marks[i], label: bookmarkLabel(marks[i], false) });
  }
  items.push(sep());
  items.push({
    id: "add",
    accessKey: "A",
    label: shortcutLabel("Add bookmark", "Ctrl+D")
  });
  if (canImportBookmarks()) items.push({ id: "import", label: "Import GTK bookmarks" });
  items.push({ id: "renameMark", label: "Rename bookmark", disabled: index < 0 });
  items.push({ id: "removeMark", label: "Remove bookmark", disabled: index < 0 });
  items.push({ id: "upMark", label: "Move bookmark up", disabled: index <= 0 });
  items.push({
    id: "downMark",
    label: "Move bookmark down",
    disabled: index < 0 || index >= marks.length - 1
  });
  return items;
}

function helpItems(): MenuItem[] {
  return [
    { id: "contents", accessKey: "C", label: shortcutLabel("Contents", "F1") },
    { id: "shortcuts", label: "Keyboard shortcuts…" },
    { id: "about", accessKey: "A", label: "About Explorer" }
  ];
}

function fileAction(id: string): void {
  if (remoteCommand(activePane.value, id)) return;
  if (id === "open") activate(currentTab().focus);
  else if (id === "detach") detachTab();
  else if (id === "delete") askDelete();
  else if (id === "run") askRun(currentTab().focus);
  else if (id === "parent") {
    const entries = targets();
    if (entries.length === 1) openItemLocation(entryPath(currentTab(), entries[0]));
  } else if (id === "sendDesktop" || id === "sendShortcuts")
    sendSelectedFoldersOrLinks(id === "sendDesktop");
  else if (id === "openTab") openSelectedFolders(false);
  else if (id === "openWindow") newWindow(true);
  else if (id === "properties") {
    showProperties();
  } else if (id === "newWindow") {
    newWindow(false);
  } else if (id === "moveToTrash") {
    if (!isTrash() && hasTrash()) trashSelected();
  } else if (id === "removeRecent") {
    removeFromRecent();
  } else if (id === "restoreTo") {
    restoreToFolder();
  } else if (id === "restoreShow") {
    restoreSelected(true);
  } else if (id === "restore") {
    restoreSelected();
  } else if (id === "emptyTrash") {
    emptyTrash();
  } else if (id === "template") {
    chooseTemplate();
  } else if (id === "defaultApp") {
    openWith(true);
  } else if (id === "openWith") {
    openWith();
  } else if (id === "terminal") {
    openTerminalHere();
  } else if (id === "newFolder") {
    newFolderHere();
  } else if (id === "newFile") {
    newFileHere();
  } else if (id === "newTab") {
    newTab();
  } else if (id === "reopen") {
    reopenTab();
  } else if (id === "closeOthers") {
    closeOtherTabs();
  } else if (id === "closeWindow" || id === "closeWindows") {
    closeWindows(id === "closeWindows");
  } else if (id === "closeTab") {
    closePaneTab();
  } else if (id === "rename" || id === "bulk") {
    renameSelected(id === "bulk");
  } else if (id === "sendTo") {
    showExtensions("sendTo");
  } else if (id === "renamers") {
    showExtensions("renamers");
  } else if (id === "marks") {
    openMarks();
  } else if (id === "preview") {
    previewSelection();
  }
}

function editAction(id: string): void {
  if (remoteCommand(activePane.value, id)) return;
  if (id === "undo") {
    undo();
  } else if (id === "redo") {
    redo();
  } else if (id === "makeLink") {
    makeLink();
  } else if (id === "cut") {
    copySelection(true);
  } else if (id === "copy") {
    copySelection(false);
  } else if (id === "paste") {
    pasteHere();
  } else if (id === "copyPane" || id === "moveFiles") {
    transferToOtherPane(id === "moveFiles");
  } else if (id === "unselect") {
    clearSelection();
  } else if (id === "selectAll") {
    selectAll();
  } else if (id === "duplicate") {
    duplicateSelection();
  } else if (id === "pattern") {
    openPrompt("pattern", "");
  } else if (id === "extensionSettings") {
    showExtensions("extensionSettings");
  } else if (id === "actions") {
    openActions();
  } else if (id === "operations") {
    showOperations();
  } else if (id === "shortcuts") {
    openShortcuts();
  } else if (id === "preferences") {
    openPreferences();
  } else if (id === "invert") {
    invertSelection();
  }
}

function viewAction(id: string): void {
  if (id === "zoomIn") return changeZoom(1);
  if (id === "zoomOut") return changeZoom(-1);
  if (id === "normal") return changeZoom(0);
  if (id === "highlights") return toggleHighlights();
  if (id === "expandable") return toggleExpandable();
  if (id === "split") {
    requestSplit();
  } else if (id === "otherPane") {
    otherPane();
  } else if (id === "movePane") {
    moveTabToOtherPane();
  } else if (id === "toolbar") {
    openToolbar();
  } else if (id === "clearView") {
    clearFolderSettings();
  } else if (id === "sort") {
    openDialog(makeDialog("sort"));
  } else if (id === "menubar") {
    toggleMenubar();
  } else if (id === "statusbar") {
    statusbarVisible.value = !statusbarVisible.value;
  } else if (id === "columns") {
    configureColumns();
  } else if (id === "previewPane") {
    togglePreview();
  } else if (id === "tree") {
    toggleSidePane(true);
  } else if (id === "icons") {
    setViewMode("icons");
  } else if (id === "list") {
    setViewMode("list");
  } else if (id === "compact") {
    setViewMode("compact");
  } else if (id === "hidden") {
    toggleHidden();
  } else if (id === "places") {
    toggleSidePane(false);
  } else if (id === "reload") {
    reload();
  } else if (id === "pathbar") {
    toggleLocationBar("buttons");
  } else if (id === "entry") {
    toggleLocationBar("entry");
  }
}

function goAction(id: string): void {
  if (id === "previousTab" || id === "nextTab") {
    switchTab(id === "previousTab" ? -1 : 1);
    focusFiles();
  } else if (id === "back") {
    goBack();
  } else if (id === "forward") {
    goForward();
  } else if (id === "parent") {
    goUp();
  } else if (id === "home") {
    goHome();
  } else if (id === "desktop") navigateTracked(desktopFolder);
  else if (id === "templates") visitTemplates();
  else if (id === "trash") showTrash();
  else if (id === "recent") {
    navigateTracked(RECENT);
  } else if (id === "network") {
    navigateTracked(NETWORK);
  } else if (id === "computer") {
    navigateTracked(COMPUTER);
  } else if (id === "fileSystem") {
    navigateTracked("/");
  } else if (id === "connect") {
    connectServer();
  } else if (id === "location") {
    editLocation();
  } else if (id === "search") {
    openPrompt("search", "");
  }
}

function bookmarkAction(id: string): void {
  if (id === "import") {
    importBookmarks();
    return;
  }
  if (id === "add") {
    if (!remoteCommand(activePane.value, "bookmark")) addBookmarks();
    return;
  }
  const marks = bookmarks.value;
  if (id.length > 2 && id.slice(0, 2) === "bm") {
    const path = id.slice(2);
    if (marks.indexOf(path) >= 0) enterLocation(path);
    return;
  }
  const index = bookmarkIndexAtCurrent();
  if (id === "renameMark") {
    openBookmarkRename(index);
  } else if (id === "removeMark") {
    removeBookmark(index);
  } else if (id === "upMark") {
    moveBookmark(index, -1);
  } else if (id === "downMark") {
    moveBookmark(index, 1);
  }
}

function bookmarkIndexAtCurrent(): number {
  const cwd = currentTab().cwd;
  for (let i = 0; i < bookmarks.value.length; i++) {
    if (bookmarks.value[i] === cwd) {
      return i;
    }
  }
  return -1;
}

function helpAction(id: string): void {
  if (id === "contents") openHelp();
  else if (id === "shortcuts") openShortcuts();
  else if (id === "about") {
    aboutExplorer();
  }
}

export function aboutExplorer(): void {
  openInfo(
    "Explorer",
    hostLimitations([
      "A portable file manager built with Ziran.",
      "Browse with tabs, independent split panes and the folder tree.",
      "Press F1 for file operations and your current keyboard shortcuts."
    ])
  );
}

export function menuItems(index: number): MenuItem[] {
  const items =
    index === 1
      ? fileItems()
      : index === 2
        ? editItems()
        : index === 3
          ? viewItems()
          : index === 4
            ? goItems()
            : index === 5
              ? bookmarkItems()
              : helpItems();
  for (const item of items) {
    if (item.checked !== undefined && !item.kind) item.kind = "checkbox";
    item.label = shortcutLabel(item.label, "menu." + index + "." + item.id);
  }
  return items;
}

// Use the same eligibility checks for keyboard and menu activation.
export function runMenuShortcut(command: string): boolean {
  if (command === "menu.application") {
    openApplicationMenu();
    return true;
  }
  const parts = command.split(".");
  const index = Number(parts[1]);
  const id = parts.slice(2).join(".");
  if (parts[1] === "sort") {
    sortCommand(id);
    return true;
  }
  if (parts[1] === "status") {
    toggleStatusField(Number(id));
    return true;
  }
  const item = menuItems(index).find((row) => row.id === id);
  if (!item || item.kind === "separator" || item.disabled) return true;
  if (index === 1) fileAction(id);
  else if (index === 2) editAction(id);
  else if (index === 3) viewAction(id);
  else if (index === 4) goAction(id);
  else if (index === 5) bookmarkAction(id);
  else if (index === 6) helpAction(id);
  return true;
}

export function openMenu(index: number): void {
  const names = ["file", "edit", "view", "go", "bookmarks", "help"];
  const items = menuItems(index);
  setMenuIndex(index);
  for (const item of items) {
    if (item.kind !== "separator" && !item.disabled) {
      focus("explorer-menu-" + names[index - 1] + "-item-" + item.id);
      return;
    }
  }
}

export function MenuBar(): Element {
  return (
    <div
      className="explorer-menubar"
      when={
        menubarVisible.value || (menuIndex.value > 0 && menuIndex.value < applicationMenu)
      }
    >
      <Menu
        id="explorer-menu-file"
        label={() => "File"}
        open={() => menuIndex.value === 1}
        onOpenChange={(value) => setMenuIndex(value ? 1 : 0)}
        items={() => menuItems(1)}
        onSelect={fileAction}
      />
      <Menu
        id="explorer-menu-edit"
        width={() => Math.min(376, viewport().width - 16)}
        label={() => "Edit"}
        open={() => menuIndex.value === 2}
        onOpenChange={(value) => setMenuIndex(value ? 2 : 0)}
        items={() => menuItems(2)}
        onSelect={editAction}
      />
      <Menu
        id="explorer-menu-view"
        label={() => "View"}
        open={() => menuIndex.value === 3}
        onOpenChange={(value) => setMenuIndex(value ? 3 : 0)}
        items={() => menuItems(3)}
        onSelect={viewAction}
      />
      <Menu
        id="explorer-menu-go"
        label={() => "Go"}
        open={() => menuIndex.value === 4}
        onOpenChange={(value) => setMenuIndex(value ? 4 : 0)}
        items={() => menuItems(4)}
        onSelect={goAction}
      />
      <Menu
        id="explorer-menu-bookmarks"
        label={() => "Bookmarks"}
        open={() => menuIndex.value === 5}
        onOpenChange={(value) => setMenuIndex(value ? 5 : 0)}
        items={() => menuItems(5)}
        onSelect={bookmarkAction}
      />
      <Menu
        id="explorer-menu-help"
        label={() => "Help"}
        open={() => menuIndex.value === 6}
        onOpenChange={(value) => setMenuIndex(value ? 6 : 0)}
        items={() => menuItems(6)}
        onSelect={helpAction}
      />
    </div>
  );
}

function toolIcon(id: string): number {
  const found = iconNamed(id);
  return found === undefined ? 0 : found.id;
}

const homeIcon = toolIcon("home");
const trashIcon = toolIcon("trash");

function actionButton(key: string): Element | null {
  const action = folderActions().find((item) => item.id === key);
  if (!action) return null;
  const size = smallToolbar.value ? 16 : 22;
  const image = action.icon ? sidebarImage(action.icon, size) : undefined;
  return (
    <button
      className={image !== undefined ? "explorer-tool" : "explorer-tool named"}
      aria-label={action.name}
      title={
        (action.description || action.name) +
        (action.shortcut ? "  " + action.shortcut : "")
      }
      disabled={!actionMatches(action, actionSelection(-1))}
      onClick={() => runAction(action, -1)}
    >
      {image !== undefined ? (
        <img src={image} width={size} height={size} aria-hidden="true" />
      ) : (
        action.name
      )}
    </button>
  );
}

function toolbarButton(id: string): Element | null {
  if (id.startsWith(actionTool)) return actionButton(id.slice(actionTool.length));

  const tab = currentTab();
  const themed = desktopCapabilities().icons;
  const symbolic = symbolicToolbar.value;
  const size = smallToolbar.value ? 16 : 22;
  const symbol = (name: string) => themePicture(name, size, symbolic);
  if (id === "Back")
    return (
      <button
        className="explorer-tool"
        disabled={tab.back.length === 0}
        aria-label="Back"
        onContextMenu={(event) => {
          openContextMenu(event.clientX, event.clientY, -1, "back");
          return true;
        }}
        title={shortcutLabel("Back", "Alt+ArrowLeft")}
        onClick={() => goBack()}
      >
        {themed ? symbol("go-previous") : "‹"}
      </button>
    );
  if (id === "Forward")
    return (
      <button
        className="explorer-tool"
        disabled={tab.forward.length === 0}
        aria-label="Forward"
        onContextMenu={(event) => {
          openContextMenu(event.clientX, event.clientY, -1, "forward");
          return true;
        }}
        title={shortcutLabel("Forward", "Alt+ArrowRight")}
        onClick={() => goForward()}
      >
        {themed ? symbol("go-next") : "›"}
      </button>
    );
  if (id === "Up")
    return (
      <button
        className="explorer-tool up"
        disabled={tab.cwd === "/"}
        aria-label="Up"
        title={shortcutLabel("Parent folder", "Alt+ArrowUp")}
        onClick={() => goUp()}
      >
        {themed ? symbol("go-up") : "↑"}
      </button>
    );
  if (id === "Home")
    return (
      <button
        className="explorer-tool home"
        aria-label="Home"
        title={shortcutLabel("Home", "Alt+Home")}
        onClick={() => goHome()}
      >
        {themed ? (
          symbol("go-home")
        ) : (
          <Icon
            id={() => homeIcon}
            size={smallToolbar.value ? 18 : 24}
            label={() => "Home"}
          />
        )}
      </button>
    );
  if (id === "Reload")
    return (
      <button
        className="explorer-tool extra"
        aria-label="Reload"
        title={shortcutLabel("Reload", "F5")}
        onClick={() => reload()}
      >
        {themed ? symbol("view-refresh") : "↻"}
      </button>
    );
  if (id === "Search")
    return (
      <button
        className="explorer-tool search"
        aria-label="Search"
        title={shortcutLabel("Search", "Ctrl+F")}
        onClick={() => openPrompt("search", "")}
      >
        {themed ? (
          symbol("system-search")
        ) : (
          <span className="explorer-search-symbol">⌕</span>
        )}
      </button>
    );
  if (id === "Icons")
    return (
      <button
        className={
          tab.viewMode === "icons" ? "explorer-tool mode active" : "explorer-tool mode"
        }
        aria-label="Icons"
        title={shortcutLabel("Icons", "Ctrl+1")}
        onClick={() => setViewMode("icons")}
      >
        {themed ? symbol("view-grid") : "⊞"}
      </button>
    );
  if (id === "Detailed list")
    return (
      <button
        className={
          tab.viewMode === "list" ? "explorer-tool mode active" : "explorer-tool mode"
        }
        aria-label="Detailed list"
        title={shortcutLabel("Detailed list", "Ctrl+2")}
        onClick={() => setViewMode("list")}
      >
        {themed ? symbol("view-list") : "☰"}
      </button>
    );
  if (id === "Compact")
    return (
      <button
        className={
          tab.viewMode === "compact"
            ? "explorer-tool mode active"
            : "explorer-tool mode"
        }
        aria-label={id}
        title={shortcutLabel(id, "Ctrl+3")}
        onClick={() => setViewMode("compact")}
      >
        {themed ? symbol("view-list-bullet") : "▤"}
      </button>
    );
  if (id === "New tab")
    return (
      <button
        className="explorer-tool extra"
        aria-label={id}
        title={shortcutLabel(id, "Ctrl+T")}
        onClick={() => newTab()}
      >
        {themed ? symbol("tab-new") : "+"}
      </button>
    );
  if (id === "New folder")
    return (
      <button
        className="explorer-tool extra"
        aria-label={id}
        title={shortcutLabel(id, "Ctrl+Shift+N")}
        disabled={isTrash()}
        onClick={() => newFolderHere()}
      >
        {themed ? symbol("folder-new") : "⊕"}
      </button>
    );
  if (id === "Split view")
    return (
      <button
        className="explorer-tool extra"
        aria-label={id}
        title={shortcutLabel(id, "F3")}
        aria-pressed={split.value}
        onClick={requestSplit}
      >
        {themed ? symbol("view-dual") : "◫"}
      </button>
    );
  if (id === "Hidden files")
    return (
      <button
        className="explorer-tool extra"
        aria-label={id}
        title={shortcutLabel(id, "Ctrl+H")}
        aria-pressed={tab.showHidden}
        disabled={tab.searching}
        onClick={toggleHidden}
      >
        {themed ? symbol("view-reveal") : "◉"}
      </button>
    );
  if (id === "Terminal")
    return (
      <button
        className="explorer-tool extra"
        aria-label={id}
        title={shortcutLabel(id, "F4")}
        disabled={!desktopCapabilities().terminal}
        onClick={() => openTerminalHere(-1)}
      >
        {themed ? symbol("utilities-terminal") : ">_"}
      </button>
    );
  if (id === "Undo")
    return (
      <button
        className="explorer-tool extra"
        aria-label={undoLabel.value || id}
        title={shortcutLabel(undoLabel.value || id, "Ctrl+Z")}
        disabled={!undoLabel.value || busy.value || serverHistoryPending.value}
        onClick={undo}
      >
        {themed ? symbol("edit-undo") : "↶"}
      </button>
    );
  if (id === "Redo")
    return (
      <button
        className="explorer-tool extra"
        aria-label={redoLabel.value || id}
        title={shortcutLabel(redoLabel.value || id, "Ctrl+Shift+Z")}
        disabled={!redoLabel.value || busy.value || serverHistoryPending.value}
        onClick={redo}
      >
        {themed ? symbol("edit-redo") : "↷"}
      </button>
    );
  if (id === "New window")
    return (
      <button
        className="explorer-tool extra"
        aria-label={id}
        title={shortcutLabel(id, "Ctrl+N")}
        disabled={!canOpenWindow(tab.cwd)}
        onClick={() => newWindow(false)}
      >
        {themed ? symbol("window-new") : "▣"}
      </button>
    );
  if (id === "View switcher")
    return (
      <Menu
        id="explorer-switcher"
        label={() => "Switch view"}
        triggerClassName="explorer-tool mode"
        trigger={() => (
          <span className="explorer-switch-icon">
            {themed
              ? themePicture(
                  tab.viewMode === "icons"
                    ? "view-grid"
                    : tab.viewMode === "list"
                      ? "view-list"
                      : "view-list-bullet",
                  size - 4,
                  symbolic
                )
              : tab.viewMode === "icons"
                ? "⊞"
                : tab.viewMode === "list"
                  ? "☰"
                  : "▤"}
            ▾
          </span>
        )}
        open={() => menuIndex.value === viewSwitcher}
        onOpenChange={(value) => setMenuIndex(value ? viewSwitcher : 0)}
        items={viewModeItems}
        onSelect={viewAction}
      />
    );
  if (id === "Menu")
    return (
      <button
        className="explorer-tool"
        aria-label={id}
        aria-haspopup="menu"
        aria-expanded={menuIndex.value === applicationMenu}
        id="explorer-menu-button"
        title={shortcutLabel("Menu", "menu.application")}
        onClick={openApplicationMenu}
      >
        {themed ? symbol("open-menu") : "≡"}
      </button>
    );
  if (id === "Zoom in" || id === "Zoom out" || id === "Normal size") {
    const direction = id === "Zoom in" ? 1 : id === "Zoom out" ? -1 : 0;
    return (
      <button
        className="explorer-tool extra"
        aria-label={id}
        title={shortcutLabel(
          id,
          direction === 1 ? "Ctrl+=" : direction === -1 ? "Ctrl+-" : "Ctrl+0"
        )}
        disabled={
          (direction === 1 && tab.zoom === ZOOM_LEVELS.length - 1) ||
          (direction === -1 && tab.zoom === 0)
        }
        onClick={() => changeZoom(direction)}
      >
        {themed
          ? symbol(
              direction === 1
                ? "zoom-in"
                : direction === -1
                  ? "zoom-out"
                  : "zoom-original"
            )
          : direction === 1
            ? "+"
            : direction === -1
              ? "−"
              : "↺"}
      </button>
    );
  }
  return (
    <button
      className="explorer-tool extra"
      aria-label="Trash"
      title={shortcutLabel("Trash", "menu.4.trash")}
      disabled={!hasTrash()}
      onClick={showTrash}
    >
      {themed ? (
        symbol("user-trash")
      ) : (
        <Icon
          id={() => trashIcon}
          size={smallToolbar.value ? 16 : 22}
          label={() => "Trash"}
        />
      )}
    </button>
  );
}

export function ToolBar(): Element {
  const tab = currentTab();
  const before: Element[] = [];
  const after: Element[] = [];
  let side = before;
  for (let i = 0; i < toolbar.value.length; i++) {
    const tool = toolbar.value[i];
    if (tool.id === "Location") side = after;
    else if (tool.visible) {
      const button = toolbarButton(tool.id);
      if (button) side.push(button);
    }
  }
  return (
    <div
      className={smallToolbar.value ? "explorer-toolbar small" : "explorer-toolbar"}
      role="toolbar"
      aria-label="Navigation"
      when={locationBar.value !== "hidden" || editingLocation.value}
      onFrame={tickNavigation}
      onContextMenu={() => {
        openToolbar();
        return true;
      }}
    >
      {before}
      <div
        id="explorer-crumbs"
        className="explorer-location"
        when={locationBar.value === "buttons" && !editingLocation.value}
      >
        {crumbs(tab.cwd)}
      </div>
      <button
        className="explorer-location-flat"
        when={locationBar.value === "entry" && !editingLocation.value}
        title={shortcutLabel("Edit location", "Ctrl+L")}
        onClick={editLocation}
      >
        {desktopCapabilities().icons ? (
          themePicture(locationIcon(), 16)
        ) : (
          <span className="explorer-folder-small" aria-hidden="true" />
        )}
        <span className="explorer-address-text">{tab.cwd}</span>
      </button>
      <input
        id="explorer-address"
        aria-label="Location"
        className="explorer-address"
        when={editingLocation.value}
        value={locationText.value}
        onInput={updateLocation}
        onBlur={() => {
          clearLocation();
          editingLocation.value = false;
        }}
        onKeyDown={locationKey}
      />
      <LocationList />
      {after}
    </div>
  );
}

// Reveal the current folder after navigation or resizing. Leave manual scrolling alone.
let shownPath = "";
let shownWidth = 0;
function tickNavigation(time: number): boolean {
  const changed = tickLocation(time);
  const bar =
    locationBar.value === "buttons" && !editingLocation.value
      ? bounds("explorer-crumbs")
      : undefined;
  if (!bar || bar.width <= 0) {
    shownPath = "";
    return changed;
  }
  const cwd = currentTab().cwd;
  if (shownPath === cwd && shownWidth === bar.width) return changed;
  shownPath = cwd;
  shownWidth = bar.width;
  return scrollTo("explorer-crumbs", 10000000, null) || changed;
}
function crumbs(cwd: string): Element[] {
  const parts: Element[] = [];
  const paths = breadcrumbPaths(cwd);
  if (!paths.length) return [<span>{virtualName(cwd)}</span>];
  for (let i = 0; i < paths.length; i++) {
    const target = paths[i];
    parts.push(
      <button
        className="explorer-crumb"
        id={"explorer-crumb-" + i}
        title={target}
        pointerMiddle={true}
        onPointerDown={() => true}
        onPointerUp={(event) => releasePlace(event.button, target)}
        onClick={() => navigateTracked(target)}
      >
        {virtualName(target) || (target === "/" ? "/" : baseName(target))}
      </button>
    );
  }
  return parts;
}

let pressedTab = "";
const tabDestination = signal("");
function tabAt(x: number, y: number): string {
  for (let pane = 0; pane < (split.value ? 2 : 1); pane++) {
    const list = paneTabs(pane);
    for (let i = 0; i < list.length; i++) {
      const box = bounds("explorer-tab-" + list[i].id);
      if (
        box &&
        x >= box.x &&
        x < box.x + box.width &&
        y >= box.y &&
        y < box.y + box.height
      )
        return list[i].id;
    }
  }
  return "";
}
function endTabDrag(): void {
  pressedTab = "";
  tabDestination.value = "";
}
function releaseTab(pane: number, id: string, x: number, y: number): void {
  if (pressedTab !== id) return;
  const destination = tabAt(x, y);
  endTabDrag();
  if (!destination) return;
  activatePane(pane);
  const list = tabs.value;
  let from = -1;
  for (let i = 0; i < list.length; i++) if (list[i].id === id) from = i;
  if (from < 0) return;
  selectTab(from);
  for (let i = 0; i < list.length; i++)
    if (list[i].id === destination) {
      moveTab(i - from);
      return;
    }
  if (!split.value) return;
  const other = paneTabs(1 - pane);
  for (let i = 0; i < other.length; i++)
    if (other[i].id === destination) {
      moveTabToOtherPane();
      if (currentTab().id === id) moveTab(i - active.value);
      return;
    }
}
export function TabStrip(props: { pane: number }): Element {
  const list = paneTabs(props.pane);
  const body: Element[] = [];
  for (let i = 0; i < list.length; i++) {
    const tab = list[i];
    const index = i;
    body.push(
      <div
        key={tab.id}
        id={"explorer-tab-" + tab.id}
        className={
          (index === paneActive(props.pane) ? "explorer-tab active" : "explorer-tab") +
          (tabDestination.value === tab.id ? " destination" : "")
        }
        onClick={() => {
          activatePane(props.pane);
          selectTab(index);
        }}
      >
        <button
          role="tab"
          title={tab.cwd}
          onContextMenu={(event) => {
            activatePane(props.pane);
            selectTab(index);
            openContextMenu(event.clientX, event.clientY, index, "tabs");
            return true;
          }}
          pointerMiddle={true}
          onPointerDown={(event) => {
            if (event.button === 0) {
              pressedTab = tab.id;
              return true;
            }
            if (event.button !== 1 || !middleClose.value) return false;
            closeTabAt(props.pane, index);
            return true;
          }}
          onPointerMove={(event) => {
            if (pressedTab !== tab.id) return false;
            const target = tabAt(event.clientX, event.clientY);
            tabDestination.value = target === pressedTab ? "" : target;
            return true;
          }}
          onPointerCancel={endTabDrag}
          onPointerUp={(event) => {
            if (event.button === 0)
              releaseTab(props.pane, tab.id, event.clientX, event.clientY);
            return true;
          }}
          aria-selected={index === paneActive(props.pane)}
          className="explorer-tab-label"
          onClick={(event) => {
            if (event.detail > 0) return true;
            activatePane(props.pane);
            selectTab(index);
            return true;
          }}
        >
          {virtualName(tab.cwd) || (fullTabPaths.value ? tab.cwd : baseName(tab.cwd))}
        </button>
        <button
          className="explorer-tab-close"
          aria-label="Close tab"
          onClick={() => {
            closeTabAt(props.pane, index);
            return true;
          }}
        >
          ×
        </button>
      </div>
    );
  }
  return (
    <div
      className="explorer-tabstrip"
      when={alwaysTabs.value || list.length > 1 || split.value}
      role="tablist"
      aria-label={"Pane " + (props.pane + 1) + " tabs"}
    >
      {body}
      <button
        className="explorer-tab-new"
        aria-label="New tab"
        onClick={() => {
          activatePane(props.pane);
          newTab();
        }}
      >
        +
      </button>
    </div>
  );
}

const availablePlaces = signal<boolean[]>([true]);
let placesTime = -10000;

function refreshPlaces(time: number): boolean {
  const badgesChanged = refreshBadges(time, PLACES, bookmarks.value);
  if (time - placesTime < 5000) {
    return badgesChanged;
  }
  placesTime = time;
  const next = [true];
  let changed = false;
  for (let i = 1; i < PLACES.length; i++) {
    if (!PLACES[i].path) {
      next.push(false);
      continue;
    }
    const result = filesystem({ action: "stat", path: PLACES[i].path });
    const exists =
      result.ok && result.entry !== undefined && result.entry.kind === "directory";
    next.push(exists);
    if (availablePlaces.value[i] !== exists) {
      changed = true;
    }
  }
  if (changed) {
    availablePlaces.value = next;
  }
  return changed || badgesChanged;
}

function placePicture(name: string): Element {
  return sidebarPicture(name, placeSize.value, symbolicSidebar.value);
}
// A large icon can be wider than the entire pane. Let the scrollable sidebar
// expose the label as well, without changing the user's divider position.
function sidebarMinimum(size: number): string {
  return size > 48 ? "min-width:" + (size + 132) + "px" : "";
}
function releasePlace(button: number, path: string): boolean {
  if (button === 0) {
    enterLocation(path);
    focusFiles();
  } else if (button === 1) enterLocation(path, middleWindow.value ? "window" : "tab");
  return true;
}
function deviceFolder(path: string, action: "folder" | "properties"): void {
  deviceMenu.value = 0;
  const branch = inspectFolder(path);
  if (branch) sidebarFolderAction(action, branch);
}
let pressedBookmark = "";
const bookmarkDestination = signal("");
function bookmarkAt(x: number, y: number): string {
  for (let i = 0; i < bookmarks.value.length; i++) {
    const box = bounds("explorer-bookmark-" + i);
    if (
      box &&
      x >= box.x &&
      y >= box.y &&
      x < box.x + box.width &&
      y < box.y + box.height
    )
      return bookmarks.value[i];
  }
  return "";
}
function endBookmarkDrag(): void {
  pressedBookmark = "";
  bookmarkDestination.value = "";
}
export function SideBar(): Element {
  const body: Element[] = [];
  const minimum = sidebarMinimum(placeSize.value);
  for (let i = 0; i < PLACES.length; i++) {
    if (!visiblePlaces.value[i] || !availablePlaces.value[i]) {
      continue;
    }
    const place = PLACES[i];
    body.push(
      <button
        id={"explorer-place-" + i}
        style={minimum}
        className={
          currentTab().cwd === place.path ? "explorer-place active" : "explorer-place"
        }
        onContextMenu={(event) => {
          openContextMenu(event.clientX, event.clientY, i, "place");
          return true;
        }}
        pointerMiddle={true}
        onPointerDown={() => true}
        onPointerUp={(event) => releasePlace(event.button, place.path)}
        onClick={() => navigateTracked(place.path)}
      >
        {placePicture(i === 0 ? "user-home" : placeIcon(place.path))}
        <span>
          {shortcutBadge(place.path)}
          {place.name}
        </span>
      </button>
    );
  }
  if (desktopCapabilities().recent && visiblePlaces.value[PLACES.length + 1])
    body.push(
      <button
        onContextMenu={(event) => {
          openContextMenu(event.clientX, event.clientY, PLACES.length + 1, "place");
          return true;
        }}
        className={isRecent() ? "explorer-place active" : "explorer-place"}
        style={minimum}
        pointerMiddle={true}
        onPointerDown={() => true}
        onPointerUp={(event) => releasePlace(event.button, RECENT)}
        onClick={() => navigateTracked(RECENT)}
      >
        {placePicture("document-open-recent")}
        <span>Recent</span>
      </button>
    );
  body.push(
    <button
      id="explorer-trash"
      style={minimum}
      className={isTrash() ? "explorer-place active" : "explorer-place"}
      onContextMenu={(event) => {
        openContextMenu(event.clientX, event.clientY, PLACES.length, "place");
        return true;
      }}
      when={hasTrash() && visiblePlaces.value[PLACES.length]}
      pointerMiddle={true}
      onPointerDown={() => true}
      onPointerUp={(event) => releasePlace(event.button, "trash:///")}
      onClick={() => showTrash()}
    >
      {placePicture("user-trash")}
      <span>Trash</span>
    </button>
  );
  const marks = bookmarks.value;
  if (marks.length > 0) {
    body.push(
      <div
        className="explorer-place-header"
        id="explorer-bookmarks-heading"
        title="Drop folders to bookmark them. Right-click to choose visible bookmarks"
        onContextMenu={(event) => {
          openContextMenu(event.clientX, event.clientY, -1, "bookmarks");
          return true;
        }}
      >
        Bookmarks
      </div>
    );
    for (let i = 0; i < marks.length; i++) {
      const mark = marks[i];
      if (hiddenBookmarks.value.indexOf(mark) >= 0) continue;
      body.push(
        <button
          className={
            bookmarkDestination.value === mark
              ? "explorer-place active"
              : "explorer-place"
          }
          id={"explorer-bookmark-" + i}
          style={minimum}
          title={mark}
          onContextMenu={(event) => {
            openContextMenu(event.clientX, event.clientY, i, "bookmark");
            return true;
          }}
          pointerMiddle={true}
          onPointerDown={(event) => {
            if (event.button === 0) pressedBookmark = mark;
            return true;
          }}
          onPointerMove={(event) => {
            if (pressedBookmark !== mark) return false;
            const target = bookmarkAt(event.clientX, event.clientY);
            bookmarkDestination.value = target === mark ? "" : target;
            return true;
          }}
          onPointerCancel={endBookmarkDrag}
          onPointerUp={(event) => {
            if (event.button !== 0) return releasePlace(event.button, mark);
            if (pressedBookmark !== mark) return false;
            const target = bookmarkAt(event.clientX, event.clientY);
            endBookmarkDrag();
            if (target === mark) return releasePlace(0, mark);
            if (target) moveBookmark(i, marks.indexOf(target) - i);
            return true;
          }}
          onClick={() => enterLocation(mark)}
        >
          {placePicture(placeIcon(mark) || (mark.includes("://") ? "folder-remote" : "folder"))}
          <span>
            {shortcutBadge(mark)}
            {bookmarkLabel(mark, true)}
          </span>
        </button>
      );
    }
  }
  return (
    <div
      id="explorer-sidebar"
      style={viewport().width > 650 ? "width:" + (displayedWidth() - 6) + "px;" : ""}
      onFrame={refreshPlaces}
      className={
        treeVisible.value || placeSize.value > 48
          ? "explorer-sidebar expanded"
          : "explorer-sidebar"
      }
      aria-label="Places and folders"
      when={sidebarVisible.value}
    >
      <div
        className="explorer-place-header"
        id="explorer-places-heading"
        title="Drop folders to bookmark them. Right-click to choose visible places"
        onContextMenu={(event) => {
          openContextMenu(event.clientX, event.clientY, -1, "places");
          return true;
        }}
      >
        Places
      </div>
      <button
        when={deviceVisible(COMPUTER)}
        style={minimum}
        className={
          currentTab().cwd === COMPUTER ? "explorer-place active" : "explorer-place"
        }
        pointerMiddle={true}
        onPointerDown={() => true}
        onPointerUp={(event) => releasePlace(event.button, COMPUTER)}
        onClick={() => navigateTracked(COMPUTER)}
      >
        {placePicture("computer")}
        <span>Computer</span>
      </button>
      {body}
      <button
        className="explorer-place"
        aria-expanded={treeVisible.value}
        onClick={() => {
          treeVisible.value = !treeVisible.value;
        }}
      >
        <span className="explorer-disclosure">{treeVisible.value ? "▾" : "▸"}</span>
        <span>Folders</span>
      </button>
      <div when={treeVisible.value} style={sidebarMinimum(treeSize.value)}>
        <DirectoryTree />
      </div>
      <Volumes />
    </div>
  );
}

function Volumes(): Element {
  const items: Element[] = [];
  for (let i = 0; i < devices.value.length; i++) {
    const item = devices.value[i];
    if (!deviceVisible(deviceKey(item))) continue;
    items.push(
      <div className="explorer-device">
        <button
          className="explorer-place"
          id={"explorer-device-" + i}
          title={item.path || item.name}
          disabled={!item.path && !item.uri && !item.canMount}
          onContextMenu={() => {
            deviceMenu.value = item.id;
            return true;
          }}
          pointerMiddle={true}
          onPointerDown={() => true}
          onPointerUp={(event) => {
            if (event.button === 0) openDevice(item, "current");
            else if (event.button === 1)
              openDevice(item, middleWindow.value ? "window" : "tab");
            return true;
          }}
          onClick={() => openDevice(item, "current")}
        >
          {placePicture(item.uri ? "folder-remote" : "drive-removable-media")}
          <span>{item.name}</span>
        </button>
        <button
          className="explorer-tool"
          aria-label={"Options for " + item.name}
          onClick={() => {
            deviceMenu.value = deviceMenu.value === item.id ? 0 : item.id;
          }}
        >
          …
        </button>
        <button
          className="explorer-tool"
          title={ejectLabel(item)}
          aria-label={ejectLabel(item) + " " + item.name}
          when={item.canEject}
          disabled={busy.value || deviceBusy.value}
          onClick={() => deviceAction(item, "eject")}
        >
          ⏏
        </button>
      </div>
    );
    if (deviceMenu.value === item.id) {
      items.push(
        <div>
          <button
            className="explorer-place"
            when={item.canMount}
            disabled={deviceBusy.value}
            onClick={() => deviceAction(item, "mount")}
          >
            Mount
          </button>
          <button
            className="explorer-place"
            when={item.canUnmount}
            disabled={deviceBusy.value || busy.value}
            onClick={() => deviceAction(item, "unmount")}
          >
            Unmount
          </button>
          <button
            className="explorer-place"
            when={item.canEject}
            disabled={deviceBusy.value || busy.value}
            onClick={() => deviceAction(item, "eject")}
          >
            {ejectLabel(item)}
          </button>
          <button
            className="explorer-place"
            when={!!item.path || !!item.uri || item.canMount}
            onClick={() => openDevice(item, "tab")}
          >
            Open in New Tab
          </button>
          <button
            className="explorer-place"
            when={
              (!!item.path || !!item.uri || item.canMount) &&
              desktopCapabilities().newWindow
            }
            onClick={() => openDevice(item, "window")}
          >
            Open in New Window
          </button>
          <button
            className="explorer-place"
            when={item.path !== ""}
            disabled={busy.value}
            onClick={() => {
              deviceMenu.value = 0;
              transferSelection(item.path, false);
            }}
          >
            Copy Here
          </button>
          <button
            className="explorer-place"
            when={item.path !== ""}
            onClick={() => deviceFolder(item.path, "folder")}
          >
            Create Folder…
          </button>
          <button
            className="explorer-place"
            when={item.path !== ""}
            onClick={() => deviceFolder(item.path, "properties")}
          >
            Properties
          </button>
          <button
            className="explorer-place"
            onClick={() => toggleDevice(deviceKey(item))}
          >
            Hide from Devices
          </button>
        </div>
      );
    }
  }
  for (let i = 0; i < volumes.value.length; i++) {
    const volume = volumes.value[i];
    let known = volume.path === "/";
    for (let j = 0; j < devices.value.length; j++) {
      if (devices.value[j].path === volume.path) known = true;
    }
    if (!known && deviceVisible(volume.path))
      items.push(
        <button
          className="explorer-place"
          id={"explorer-volume-" + i}
          title={volume.path}
          pointerMiddle={true}
          onPointerDown={() => true}
          onPointerUp={(event) => releasePlace(event.button, volume.path)}
          onClick={() => navigateTracked(volume.path)}
        >
          {placePicture("drive-harddisk")}
          <span>{volume.name}</span>
        </button>
      );
  }
  return (
    <div className="explorer-volumes" style={sidebarMinimum(placeSize.value)}>
      <div
        className="explorer-place-header"
        title="Right-click to choose visible devices"
        onContextMenu={(event) => {
          openContextMenu(event.clientX, event.clientY, -1, "devices");
          return true;
        }}
      >
        Devices
      </div>
      <button
        id="explorer-root"
        when={deviceVisible("/")}
        className={
          currentTab().cwd === "/" && homeDirectory !== "/"
            ? "explorer-place active"
            : "explorer-place"
        }
        pointerMiddle={true}
        onPointerDown={() => true}
        onPointerUp={(event) => releasePlace(event.button, "/")}
        onClick={() => navigateTracked("/")}
      >
        {placePicture("drive-harddisk")}
        <span>File System</span>
      </button>
      {items}
      <div
        className="explorer-place-header"
        when={
          (desktopCapabilities().network && deviceVisible(NETWORK)) ||
          desktopCapabilities().devices
        }
      >
        Network
      </div>
      <button
        when={desktopCapabilities().network && deviceVisible(NETWORK)}
        className={
          isNetwork(currentTab().cwd) ? "explorer-place active" : "explorer-place"
        }
        pointerMiddle={true}
        onPointerDown={() => true}
        onPointerUp={(event) => releasePlace(event.button, NETWORK)}
        onClick={() => navigateTracked(NETWORK)}
      >
        {placePicture("network-workgroup")}
        <span>Browse Network</span>
      </button>
      <button
        className="explorer-place"
        when={desktopCapabilities().devices}
        disabled={deviceBusy.value}
        onClick={connectServer}
      >
        Connect to Server…
      </button>
      <p role="status" when={deviceError.value !== ""}>
        {deviceError.value}
      </p>
    </div>
  );
}

export function StatusBar(): Element {
  return (
    <div
      className="explorer-statusbar"
      onContextMenu={(event) => {
        openContextMenu(event.clientX, event.clientY, -1, "status");
        return true;
      }}
      when={
        statusbarVisible.value ||
        !!typeaheadHint.value ||
        busy.value ||
        queued.value.length > 0 ||
        deviceBusy.value ||
        error.value !== ""
      }
    >
      <span
        role="status"
        aria-live="polite"
        className={error.value.length > 0 ? "explorer-status error" : "explorer-status"}
      >
        {error.value.length > 0
          ? error.value
          : busy.value
            ? progress.value
            : typeaheadHint.value ||
              (mountedParents[currentTab().cwd]
                ? status.value || mountedListingMessage(activePane.value)
                : status.value +
                  (statusbarVisible.value && statusFields.value[8]
                    ? imageDimensions()
                    : ""))}
      </span>
      <button
        className="explorer-tool"
        when={!!secondProgress.value || queued.value.length > 0}
        onClick={showOperations}
      >
        {secondProgress.value ? "2 active" : queued.value.length + " waiting"}
      </button>
      <button className="explorer-tool" when={busy.value} onClick={togglePause}>
        {paused.value ? "Resume" : "Pause"}
      </button>
      <button
        className="explorer-tool"
        when={busy.value}
        onClick={() => cancelOperation()}
      >
        Cancel operation
      </button>
      <button className="explorer-tool" when={deviceBusy.value} onClick={cancelDevice}>
        Cancel device operation
      </button>
      <span className="explorer-free-space">
        {statusFields.value[6]
          ? freeSpace(currentTab().cwd, serverSpace(currentTab().cwd))
          : ""}
      </span>
      <span className="explorer-status-path" when={statusFields.value[7]}>
        {currentTab().cwd}
      </span>
    </div>
  );
}

export function TrashActions(props: { pane: number }): Element {
  const tab = paneTab(props.pane);
  if (!isTrashPath(tab.cwd)) return <div when={false} />;
  return (
    <div className="explorer-trash-actions" role="group" aria-label="Trash actions">
      <button
        disabled={busy.value || tab.selected.indexOf(true) < 0}
        onClick={() => {
          activatePane(props.pane);
          if (isTrash() && currentTab().selected.indexOf(true) >= 0) restoreSelected();
        }}
      >
        Restore selected items
      </button>
      <button
        disabled={busy.value || !tab.entries.length}
        onClick={() => {
          activatePane(props.pane);
          if (isTrash()) emptyTrash();
        }}
      >
        Empty Trash…
      </button>
    </div>
  );
}

export function FileView(props: { pane: number }): Element {
  if (isNetwork(paneTab(props.pane).cwd)) return <Network pane={props.pane} />;
  if (paneTab(props.pane).cwd === COMPUTER) return <Computer pane={props.pane} />;
  return <FileList pane={props.pane} />;
}
