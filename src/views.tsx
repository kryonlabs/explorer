import { signal } from "ziran";
import type { Element } from "ziran";
import { Menu } from "ziran/mui/menu";
import type { MenuItem } from "ziran/mui/menu";
import { Icon } from "ziran/icons/icon";
import { iconNamed } from "ziran/icons/catalog";
import {
  active,
  addBookmarks,
  bookmarks,
  bookmarkLabel,
  closeTab,
  copySelection,
  currentTab,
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
  openPrompt,
  paste,
  reload,
  removeBookmark,
  error,
  selectAll,
  selectTab,
  setMenuIndex,
  setViewMode,
  sidebarVisible,
  status,
  tabs,
  toggleHidden,
  togglePathbar,
  toggleSidebar,
  openInfo,
  pathbarVisible
} from "./store";
import { baseName, joinPath } from "./model";
import { desktopCapabilities, desktopVolumes } from "ziran/desktop/desktop";
import type { DesktopVolume } from "ziran/desktop/desktop";
import { FileList } from "./file-list";
import { DirectoryTree } from "./tree";
import {
  activatePane,
  closePaneTab,
  moveTabToOtherPane,
  newWindow,
  otherPane,
  paneActive,
  paneTabs,
  split,
  toggleSplit,
  treeVisible
} from "./navigation";
import { previewSelection } from "./artwork";
import { canCopyFiles, canPasteFiles, hasTrash, hostLimitations } from "./capabilities";
import {
  busy,
  canUndo,
  canRedo,
  cancelOperation,
  undo,
  redo,
  makeLink,
  trashSelected,
  restoreSelected,
  showTrash,
  emptyTrash,
  isTrash,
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
  return [
    { id: "newFolder", label: "New folder  Ctrl+Shift+N" },
    { id: "newFile", label: "New file" },
    sep(),
    { id: "newTab", label: "New tab  Ctrl+T" },
    {
      id: "newWindow",
      label: "New window  Ctrl+N",
      disabled: !desktopCapabilities().newWindow
    },
    { id: "closeTab", label: "Close tab  Ctrl+W" },
    sep(),
    { id: "rename", label: "Rename  F2" },
    { id: "trash", label: "Move to Trash  Delete", disabled: isTrash() || !hasTrash() },
    { id: "restore", label: "Restore", disabled: !isTrash() || !hasTrash() },
    { id: "emptyTrash", label: "Empty Trash…", disabled: !isTrash() || !hasTrash() },
    { id: "openWith", label: "Open with…", disabled: !desktopCapabilities().handlers },
    {
      id: "terminal",
      label: "Open Terminal here  F4",
      disabled: !desktopCapabilities().terminal
    },
    sep(),
    { id: "preview", label: "Preview  Ctrl+P" }
  ];
}

function editItems(): MenuItem[] {
  return [
    { id: "undo", label: "Undo  Ctrl+Z", disabled: !canUndo.value },
    { id: "redo", label: "Redo  Ctrl+Shift+Z", disabled: !canRedo.value },
    sep(),
    { id: "cut", label: "Cut  Ctrl+X", disabled: !canCopyFiles() },
    { id: "copy", label: "Copy  Ctrl+C", disabled: !canCopyFiles() },
    { id: "paste", label: "Paste  Ctrl+V", disabled: !canPasteFiles() },
    { id: "selectAll", label: "Select all  Ctrl+A" },
    { id: "duplicate", label: "Duplicate" },
    { id: "makeLink", label: "Make link", disabled: !desktopCapabilities().links },
    sep(),
    { id: "pattern", label: "Select by pattern  Ctrl+S" },
    { id: "invert", label: "Invert selection  Ctrl+Shift+I" }
  ];
}

function viewItems(): MenuItem[] {
  const tab = currentTab();
  return [
    { id: "icons", label: "Icons  Ctrl+1", checked: tab.viewMode === "icons" },
    { id: "list", label: "Detailed List  Ctrl+2", checked: tab.viewMode === "list" },
    {
      id: "compact",
      label: "Compact List  Ctrl+3",
      checked: tab.viewMode === "compact"
    },
    { id: "hidden", label: "Show hidden files  Ctrl+H", checked: tab.showHidden },
    { id: "places", label: "Places  Ctrl+B", checked: sidebarVisible.value },
    { id: "tree", label: "Folder tree", checked: treeVisible.value },
    { id: "split", label: "Split view  F3", checked: split.value },
    { id: "otherPane", label: "Other pane  F6", disabled: !split.value },
    { id: "movePane", label: "Move tab to other pane", disabled: !split.value },
    sep(),
    { id: "reload", label: "Reload  F5" },
    { id: "pathbar", label: "Pathbar", checked: pathbarVisible.value }
  ];
}

function goItems(): MenuItem[] {
  const tab = currentTab();
  return [
    { id: "back", label: "Back  Alt+Left", disabled: tab.back.length === 0 },
    { id: "forward", label: "Forward  Alt+Right", disabled: tab.forward.length === 0 },
    { id: "parent", label: "Parent  Alt+Up" },
    { id: "home", label: "Home  Alt+Home" },
    { id: "fileSystem", label: "File System" },
    sep(),
    { id: "location", label: "Location  Ctrl+L" },
    { id: "search", label: "Search  Ctrl+F" }
  ];
}

function bookmarkItems(): MenuItem[] {
  const marks = bookmarks.value;
  const index = bookmarkIndexAtCurrent();
  const items: MenuItem[] = [];
  for (let i = 0; i < marks.length; i++) {
    items.push({ id: "bm" + i, label: bookmarkLabel(marks[i], false) });
  }
  items.push(sep());
  items.push({ id: "add", label: "Add bookmark  Ctrl+D" });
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
  return [{ id: "about", label: "About Explorer  F1" }];
}

function fileAction(id: string): void {
  if (id === "newWindow") {
    newWindow(false);
  } else if (id === "trash") {
    trashSelected();
  } else if (id === "restore") {
    restoreSelected();
  } else if (id === "emptyTrash") {
    emptyTrash();
  } else if (id === "openWith") {
    openWith();
  } else if (id === "terminal") {
    openTerminalHere();
  } else if (id === "newFolder") {
    openPrompt("folder", "New Folder");
  } else if (id === "newFile") {
    openPrompt("file", "New file");
  } else if (id === "newTab") {
    newTab();
  } else if (id === "closeTab") {
    closePaneTab();
  } else if (id === "rename") {
    openPrompt("rename", focusedName());
  } else if (id === "preview") {
    previewSelection();
  }
}

function focusedName(): string {
  const tab = currentTab();
  const entry = tab.entries[tab.focus];
  return entry === undefined ? "" : entry.name;
}

function editAction(id: string): void {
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
    paste();
  } else if (id === "selectAll") {
    selectAll();
  } else if (id === "duplicate") {
    duplicateSelection();
  } else if (id === "pattern") {
    openPrompt("pattern", "");
  } else if (id === "invert") {
    invertSelection();
  }
}

function viewAction(id: string): void {
  if (id === "split") {
    toggleSplit();
  } else if (id === "otherPane") {
    otherPane();
  } else if (id === "movePane") {
    moveTabToOtherPane();
  } else if (id === "tree") {
    treeVisible.value = !treeVisible.value;
  } else if (id === "icons") {
    setViewMode("icons");
  } else if (id === "list") {
    setViewMode("list");
  } else if (id === "compact") {
    setViewMode("compact");
  } else if (id === "hidden") {
    toggleHidden();
  } else if (id === "places") {
    toggleSidebar();
  } else if (id === "reload") {
    reload();
  } else if (id === "pathbar") {
    togglePathbar();
  }
}

function goAction(id: string): void {
  if (id === "back") {
    goBack();
  } else if (id === "forward") {
    goForward();
  } else if (id === "parent") {
    goUp();
  } else if (id === "home") {
    goHome();
  } else if (id === "fileSystem") {
    navigateTracked("/");
  } else if (id === "location") {
    openPrompt("location", currentTab().cwd);
  } else if (id === "search") {
    openPrompt("search", "");
  }
}

function bookmarkAction(id: string): void {
  if (id === "add") {
    addBookmarks();
    return;
  }
  const marks = bookmarks.value;
  if (id.length > 2 && id.slice(0, 2) === "bm") {
    const index = parseDigits(id.slice(2));
    if (index >= 0 && index < marks.length) {
      navigateTracked(marks[index]);
    }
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

function parseDigits(text: string): number {
  let value = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 48 || code > 57) {
      return -1;
    }
    value = value * 10 + (code - 48);
  }
  return value;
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
  if (id === "about") {
    aboutExplorer();
  }
}

export function aboutExplorer(): void {
  openInfo(
    "Explorer",
    hostLimitations([
      "A portable file manager built with Ziran.",
      "Browse with tabs, independent split panes and the folder tree.",
      "F3 toggles split view; F6 focuses the other pane.",
      "Delete moves files to Trash; Shift+Delete asks to remove them permanently.",
      "Ctrl+N opens an independent window on supported desktop hosts."
    ])
  );
}

export function MenuBar(): Element {
  return (
    <div className="explorer-menubar" when={menubarVisible.value}>
      <Menu
        id="explorer-menu-file"
        label={() => "File"}
        open={() => menuIndex.value === 1}
        onOpenChange={(value) => setMenuIndex(value ? 1 : 0)}
        items={fileItems}
        onSelect={fileAction}
      />
      <Menu
        id="explorer-menu-edit"
        label={() => "Edit"}
        open={() => menuIndex.value === 2}
        onOpenChange={(value) => setMenuIndex(value ? 2 : 0)}
        items={editItems}
        onSelect={editAction}
      />
      <Menu
        id="explorer-menu-view"
        label={() => "View"}
        open={() => menuIndex.value === 3}
        onOpenChange={(value) => setMenuIndex(value ? 3 : 0)}
        items={viewItems}
        onSelect={viewAction}
      />
      <Menu
        id="explorer-menu-go"
        label={() => "Go"}
        open={() => menuIndex.value === 4}
        onOpenChange={(value) => setMenuIndex(value ? 4 : 0)}
        items={goItems}
        onSelect={goAction}
      />
      <Menu
        id="explorer-menu-bookmarks"
        label={() => "Bookmarks"}
        open={() => menuIndex.value === 5}
        onOpenChange={(value) => setMenuIndex(value ? 5 : 0)}
        items={bookmarkItems}
        onSelect={bookmarkAction}
      />
      <Menu
        id="explorer-menu-help"
        label={() => "Help"}
        open={() => menuIndex.value === 6}
        onOpenChange={(value) => setMenuIndex(value ? 6 : 0)}
        items={helpItems}
        onSelect={helpAction}
      />
    </div>
  );
}

function toolIcon(id: string): number {
  const found = iconNamed(id);
  return found === undefined ? 0 : found.id;
}

export function ToolBar(): Element {
  const tab = currentTab();
  const backIcon = toolIcon("backward");
  const forwardIcon = toolIcon("forward");
  const homeIcon = toolIcon("home");
  return (
    <div className="explorer-toolbar">
      <button
        className="explorer-tool"
        disabled={tab.back.length === 0}
        aria-label="Back"
        onClick={() => goBack()}
      >
        <Icon id={() => backIcon} size={16} label={() => "Back"} />
      </button>
      <button
        className="explorer-tool"
        disabled={tab.forward.length === 0}
        aria-label="Forward"
        onClick={() => goForward()}
      >
        <Icon id={() => forwardIcon} size={16} label={() => "Forward"} />
      </button>
      <button className="explorer-tool" aria-label="Up" onClick={() => goUp()}>
        Up
      </button>
      <button className="explorer-tool" aria-label="Home" onClick={() => goHome()}>
        <Icon id={() => homeIcon} size={16} label={() => "Home"} />
      </button>
      <div className="explorer-location" when={pathbarVisible.value}>
        {crumbs(tab.cwd)}
      </div>
      <button
        className="explorer-location-flat"
        when={!pathbarVisible.value}
        onClick={() => openPrompt("location", tab.cwd)}
      >
        {tab.cwd}
      </button>
      <div className="explorer-grow" />
    </div>
  );
}

function crumbs(cwd: string): Element[] {
  const parts: Element[] = [];
  parts.push(
    <button className="explorer-crumb" onClick={() => navigateTracked("/")}>
      /
    </button>
  );
  if (cwd === "/") {
    return parts;
  }
  let walked = "";
  let at = 0;
  while (at < cwd.length) {
    at++;
    const next = cwd.indexOf("/", at);
    const end = next < 0 ? cwd.length : next;
    const segment = cwd.slice(at, end);
    walked = walked + "/" + segment;
    const target = walked;
    parts.push(
      <button className="explorer-crumb" onClick={() => navigateTracked(target)}>
        {segment}
      </button>
    );
    if (next < 0) {
      break;
    }
    at = next;
  }
  return parts;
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
        className={
          index === paneActive(props.pane) ? "explorer-tab active" : "explorer-tab"
        }
        onClick={() => {
          activatePane(props.pane);
          selectTab(index);
        }}
      >
        <button
          role="tab"
          aria-selected={index === paneActive(props.pane)}
          className="explorer-tab-label"
          onClick={() => {
            activatePane(props.pane);
            selectTab(index);
            return true;
          }}
        >
          {baseName(tab.cwd)}
        </button>
        <button
          className="explorer-tab-close"
          aria-label="Close tab"
          onClick={() => {
            activatePane(props.pane);
            selectTab(index);
            closePaneTab();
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

const PLACES = [
  { name: "Home", path: homeDirectory },
  { name: "Desktop", path: joinPath(homeDirectory, "Desktop") },
  { name: "Documents", path: joinPath(homeDirectory, "Documents") },
  { name: "Downloads", path: joinPath(homeDirectory, "Downloads") },
  { name: "Music", path: joinPath(homeDirectory, "Music") },
  { name: "Pictures", path: joinPath(homeDirectory, "Pictures") },
  { name: "Videos", path: joinPath(homeDirectory, "Videos") }
];

export function SideBar(): Element {
  const body: Element[] = [];
  for (let i = 0; i < PLACES.length; i++) {
    const place = PLACES[i];
    body.push(
      <button
        className={
          currentTab().cwd === place.path ? "explorer-place active" : "explorer-place"
        }
        onClick={() => navigateTracked(place.path)}
      >
        {place.name}
      </button>
    );
  }
  body.push(
    <button
      className={isTrash() ? "explorer-place active" : "explorer-place"}
      disabled={!hasTrash()}
      onClick={() => showTrash()}
    >
      Trash
    </button>
  );
  const marks = bookmarks.value;
  if (marks.length > 0) {
    body.push(<div className="explorer-place-header">Bookmarks</div>);
    for (let i = 0; i < marks.length; i++) {
      const mark = marks[i];
      body.push(
        <button className="explorer-place" onClick={() => navigateTracked(mark)}>
          {bookmarkLabel(mark, true)}
        </button>
      );
    }
  }
  return (
    <div
      id="explorer-sidebar"
      className={treeVisible.value ? "explorer-sidebar expanded" : "explorer-sidebar"}
      aria-label="Places and folders"
      when={sidebarVisible.value}
    >
      <div className="explorer-place-header">Places</div>
      {body}
      <button
        className="explorer-place"
        aria-expanded={treeVisible.value}
        onClick={() => {
          treeVisible.value = !treeVisible.value;
        }}
      >
        Folders {treeVisible.value ? "−" : "+"}
      </button>
      <div when={treeVisible.value}>
        <DirectoryTree />
      </div>
      <Volumes />
    </div>
  );
}

const volumes = signal<DesktopVolume[]>([]);
const volumeError = signal("");
let volumeTime = -10000;

function Volumes(): Element {
  const items: Element[] = [];
  for (let i = 0; i < volumes.value.length; i++) {
    const volume = volumes.value[i];
    items.push(
      <button
        className="explorer-place"
        title={volume.path}
        onClick={() => navigateTracked(volume.path)}
      >
        {volume.name}
      </button>
    );
  }
  return (
    <div
      className="explorer-volumes"
      onFrame={(time) => {
        if (time - volumeTime < 5000 || !desktopCapabilities().volumes) {
          return false;
        }
        volumeTime = time;
        const result = desktopVolumes({ op: "volumes" });
        if (!result.ok) {
          volumeError.value = result.message;
          return true;
        }
        let changed = result.volumes.length !== volumes.value.length;
        for (let i = 0; !changed && i < result.volumes.length; i++) {
          changed =
            result.volumes[i].path !== volumes.value[i].path ||
            result.volumes[i].name !== volumes.value[i].name;
        }
        if (changed) {
          volumes.value = result.volumes;
        }
        volumeError.value = "";
        return changed;
      }}
    >
      <div className="explorer-place-header" when={items.length > 0}>
        Devices
      </div>
      {items}
      <p role="status" when={volumeError.value !== ""}>
        {volumeError.value}
      </p>
    </div>
  );
}

export function StatusBar(): Element {
  return (
    <div className="explorer-statusbar">
      <span
        role="status"
        aria-live="polite"
        className={error.value.length > 0 ? "explorer-status error" : "explorer-status"}
      >
        {error.value.length > 0 ? error.value : status.value}
      </span>
      <button
        className="explorer-tool"
        when={busy.value}
        onClick={() => cancelOperation()}
      >
        Cancel operation
      </button>
      <span className="explorer-status-path">{currentTab().cwd}</span>
    </div>
  );
}

export function FileView(props: { pane: number }): Element {
  return <FileList pane={props.pane} />;
}
