import { viewport } from "ziran";
import type { ClickEvent, Element } from "ziran";
import { Menu } from "ziran/mui/menu";
import type { MenuItem } from "ziran/mui/menu";
import { Icon } from "ziran/icons/icon";
import { iconNamed } from "ziran/icons/catalog";
import {
  active,
  addBookmarks,
  bookmarks,
  clickRow,
  closeTab,
  copySelection,
  currentTab,
  duplicateSelection,
  goBack,
  goForward,
  goHome,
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
  paste,
  previewFocused,
  reload,
  removeBookmark,
  error,
  selectAll,
  selectTab,
  setMenuIndex,
  setSortMode,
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
import { baseName, entryType, formatSize } from "./model";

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
    { id: "closeTab", label: "Close tab  Ctrl+W" },
    sep(),
    { id: "rename", label: "Rename  F2" },
    { id: "trash", label: "Move to Trash", disabled: true },
    { id: "restore", label: "Restore", disabled: true },
    sep(),
    { id: "preview", label: "Preview  Ctrl+P" }
  ];
}

function editItems(): MenuItem[] {
  return [
    { id: "undo", label: "Undo  Ctrl+Z", disabled: true },
    { id: "redo", label: "Redo  Ctrl+Shift+Z", disabled: true },
    sep(),
    { id: "cut", label: "Cut  Ctrl+X" },
    { id: "copy", label: "Copy  Ctrl+C" },
    { id: "paste", label: "Paste  Ctrl+V" },
    { id: "selectAll", label: "Select all  Ctrl+A" },
    { id: "duplicate", label: "Duplicate" },
    { id: "makeLink", label: "Make link", disabled: true },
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
    { id: "tree", label: "Tree", disabled: true },
    { id: "split", label: "Split view  F3", disabled: true },
    { id: "otherPane", label: "Other pane", disabled: true },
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
  const items: MenuItem[] = [];
  for (let i = 0; i < marks.length; i++) {
    items.push({ id: "bm" + i, label: marks[i] });
  }
  items.push(sep());
  items.push({ id: "add", label: "Add bookmark  Ctrl+D" });
  items.push({ id: "renameMark", label: "Rename bookmark" });
  items.push({ id: "removeMark", label: "Remove bookmark" });
  items.push({ id: "upMark", label: "Move bookmark up" });
  items.push({ id: "downMark", label: "Move bookmark down" });
  return items;
}

function helpItems(): MenuItem[] {
  return [{ id: "about", label: "About Explorer  F1" }];
}

function fileAction(id: string): void {
  if (id === "newFolder") {
    openPrompt("folder", "New Folder");
  } else if (id === "newFile") {
    openPrompt("file", "New file");
  } else if (id === "newTab") {
    newTab();
  } else if (id === "closeTab") {
    closeTab();
  } else if (id === "rename") {
    openPrompt("rename", focusedName());
  } else if (id === "preview") {
    previewFocused();
  }
}

function focusedName(): string {
  const tab = currentTab();
  const entry = tab.entries[tab.focus];
  return entry === undefined ? "" : entry.name;
}

function editAction(id: string): void {
  if (id === "cut") {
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
  if (id === "icons") {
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
  } else if (id === "home" || id === "fileSystem") {
    goHome();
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
  return 0;
}

function helpAction(id: string): void {
  if (id === "about") {
    aboutExplorer();
  }
}

export function aboutExplorer(): void {
  openInfo("Explorer", [
    "A Ziran file manager ported from the legacy Kryon Labs Explorer.",
    "Trash, undo/redo, file watching, thumbnails, open-with, modified times,",
    "split view, the tree sidebar and multiple windows are pending their",
    "C modules and are marked in the menus."
  ]);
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

export function TabStrip(): Element {
  const list = tabs.value;
  const body: Element[] = [];
  for (let i = 0; i < list.length; i++) {
    const tab = list[i];
    const index = i;
    body.push(
      <div
        className={index === active.value ? "explorer-tab active" : "explorer-tab"}
        onClick={() => selectTab(index)}
      >
        <span className="explorer-tab-label">{baseName(tab.cwd)}</span>
        <button
          className="explorer-tab-close"
          aria-label="Close tab"
          onClick={() => {
            selectTab(index);
            closeTab();
            return true;
          }}
        >
          ×
        </button>
      </div>
    );
  }
  return (
    <div className="explorer-tabstrip">
      {body}
      <button
        className="explorer-tab-new"
        aria-label="New tab"
        onClick={() => newTab()}
      >
        +
      </button>
    </div>
  );
}

const PLACES = [
  { name: "Home", path: "/" },
  { name: "Desktop", path: "/Desktop" },
  { name: "Documents", path: "/Documents" },
  { name: "Downloads", path: "/Downloads" },
  { name: "Music", path: "/Music" },
  { name: "Pictures", path: "/Pictures" },
  { name: "Videos", path: "/Videos" }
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
      className="explorer-place"
      disabled
      onClick={() => {
        status.value = "Trash is pending the missing C module";
      }}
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
          {baseName(mark) === "/" ? "File System" : baseName(mark)}
        </button>
      );
    }
  }
  return (
    <div className="explorer-sidebar" when={sidebarVisible.value}>
      <div className="explorer-place-header">Places</div>
      {body}
    </div>
  );
}

export function StatusBar(): Element {
  return (
    <div className="explorer-statusbar">
      <span
        className={error.value.length > 0 ? "explorer-status error" : "explorer-status"}
      >
        {error.value.length > 0 ? error.value : status.value}
      </span>
      <span className="explorer-status-path">{currentTab().cwd}</span>
    </div>
  );
}

function Glyph(props: { kind: string; size: number }): Element {
  const box = Math.floor(props.size);
  if (props.kind === "dir") {
    return (
      <svg width={box} height={Math.floor(box * 0.8)}>
        <rect
          x={0}
          y={Math.floor(box * 0.2)}
          width={box}
          height={Math.floor(box * 0.6)}
          rx={2}
          fill="#8fb08a"
        />
        <rect
          x={0}
          y={Math.floor(box * 0.1)}
          width={Math.floor(box * 0.45)}
          height={Math.floor(box * 0.18)}
          rx={2}
          fill="#8fb08a"
        />
      </svg>
    );
  }
  if (props.kind === "other") {
    return (
      <svg width={box} height={Math.floor(box * 0.8)}>
        <circle
          cx={Math.floor(box / 2)}
          cy={Math.floor(box * 0.5)}
          r={Math.floor(box * 0.3)}
          fill="#b0a18b"
        />
      </svg>
    );
  }
  return (
    <svg width={box} height={Math.floor(box * 0.8)}>
      <rect
        x={Math.floor(box * 0.15)}
        y={0}
        width={Math.floor(box * 0.7)}
        height={Math.floor(box * 0.8)}
        rx={2}
        fill="#9aa8bd"
      />
      <rect
        x={Math.floor(box * 0.55)}
        y={0}
        width={Math.floor(box * 0.3)}
        height={Math.floor(box * 0.25)}
        fill="#e8ecf2"
      />
    </svg>
  );
}

function entryClick(index: number, event: ClickEvent): boolean {
  clickRow(index, event.ctrlKey, event.shiftKey, event.detail >= 2);
  return true;
}

function entryContext(index: number, x: number, y: number): boolean {
  const tab = currentTab();
  if (!tab.selected[index]) {
    clickRow(index, false, false, false);
  }
  openContextMenu(x, y, index);
  return true;
}

export function FileView(): Element {
  const tab = currentTab();
  if (tab.entries.length === 0) {
    return (
      <div className="explorer-fileview">
        <p className="explorer-empty">This folder is empty or cannot be read.</p>
      </div>
    );
  }
  if (tab.viewMode === "list") {
    return <DetailedList />;
  }
  if (tab.viewMode === "compact") {
    return <CompactList />;
  }
  return <IconsView />;
}

function rowClass(index: number): string {
  const tab = currentTab();
  let className = "explorer-row";
  if (tab.selected[index]) {
    className += " selected";
  }
  if (index === tab.focus) {
    className += " focused";
  }
  return className;
}

function DetailedList(): Element {
  const tab = currentTab();
  const rows: Element[] = [];
  for (let i = 0; i < tab.entries.length; i++) {
    const index = i;
    const entry = tab.entries[i];
    rows.push(
      <div
        className={rowClass(index)}
        onClick={(event) => entryClick(index, event)}
        onContextMenu={(event) => entryContext(index, event.clientX, event.clientY)}
      >
        <span className="explorer-cell-name">
          <Glyph kind={entry.kind} size={16} />
          {entry.name}
        </span>
        <span className="explorer-cell-size">{formatSize(entry.size)}</span>
        <span className="explorer-cell-type">{entryType(entry)}</span>
      </div>
    );
  }
  return (
    <div className="explorer-fileview">
      <div className="explorer-header">
        <button
          className="explorer-header-cell name"
          onClick={() => setSortMode("name")}
        >
          Name
        </button>
        <button
          className="explorer-header-cell size"
          onClick={() => setSortMode("size")}
        >
          Size
        </button>
        <button
          className="explorer-header-cell type"
          onClick={() => setSortMode("type")}
        >
          Type
        </button>
      </div>
      <div className="explorer-rows">{rows}</div>
    </div>
  );
}

function CompactList(): Element {
  const tab = currentTab();
  const columns = columnCount(150);
  const rows: Element[] = [];
  for (let start = 0; start < tab.entries.length; start += columns) {
    const cells: Element[] = [];
    for (let i = start; i < tab.entries.length && i < start + columns; i++) {
      const index = i;
      const entry = tab.entries[i];
      cells.push(
        <div
          className={rowClass(index) + " compact"}
          onClick={(event) => entryClick(index, event)}
          onContextMenu={(event) => entryContext(index, event.clientX, event.clientY)}
        >
          <Glyph kind={entry.kind} size={16} />
          <span className="explorer-compact-name">{entry.name}</span>
        </div>
      );
    }
    rows.push(<div className="explorer-grid-row">{cells}</div>);
  }
  return <div className="explorer-fileview">{rows}</div>;
}

function IconsView(): Element {
  const tab = currentTab();
  const iconSize = iconSizeFor(tab.zoom);
  const itemWidth = Math.max(84, iconSize * 2 + 28);
  const columns = columnCount(itemWidth);
  const rows: Element[] = [];
  for (let start = 0; start < tab.entries.length; start += columns) {
    const cells: Element[] = [];
    for (let i = start; i < tab.entries.length && i < start + columns; i++) {
      const index = i;
      const entry = tab.entries[i];
      cells.push(
        <div
          className={rowClass(index) + " icon"}
          width={itemWidth}
          onClick={(event) => entryClick(index, event)}
          onContextMenu={(event) => entryContext(index, event.clientX, event.clientY)}
        >
          <Glyph kind={entry.kind} size={iconSize} />
          <span className="explorer-icon-name">{entry.name}</span>
        </div>
      );
    }
    rows.push(<div className="explorer-grid-row">{cells}</div>);
  }
  return <div className="explorer-fileview">{rows}</div>;
}

function iconSizeFor(zoom: number): number {
  const levels = [16, 22, 28, 34, 40, 48, 56, 64, 72, 84, 96, 112];
  return levels[zoom === undefined ? 3 : zoom];
}

function columnCount(itemWidth: number): number {
  const usable = usableWidth();
  const count = Math.floor(usable / itemWidth);
  return count < 1 ? 1 : count;
}

function usableWidth(): number {
  const vp = viewport();
  return vp.width - (sidebarVisible.value ? 178 : 12) - 24;
}
