import { typeahead, resetPrefix } from "./typeahead";
import { clearCounts, tickCounts, folderLabel } from "./folder-counts";
import { offset } from "./rename";
import { repeatedClick, resetClick } from "./click";
import { bounds, focus, signal } from "ziran";
import type { ClickEvent, Element, KeyEvent, PointerEvent, WheelEvent } from "ziran";
import { scrollTo } from "ziran/scroll/index";
import { VirtualList } from "ziran/ui/virtual-list";
import {
  showThumbnail,
  showEmblems,
  showHighlights,
  entryType,
  modifiedLabel,
  dateFormat,
  extension,
  formatSize,
  parentPath,
  permissions
} from "./model";
import type { Entry, SortMode } from "./model";
import {
  canExpand,
  iconSize,
  expandable,
  dialog,
  context,
  menuIndex,
  editingLocation,
  busy,
  toggleExpanded,
  activate,
  active,
  tabs,
  selectTab,
  clearSelection,
  clickRow,
  openFolderTab,
  currentTab,
  entryPath,
  openSelectedFolders,
  moveFocus,
  openContextMenu,
  setSortMode,
  spaceToggle,
  ZOOM_LEVELS
} from "./store";
import {
  activatePane,
  activePane,
  middleOpen,
  focusFiles,
  paneTab
} from "./navigation";
import { emblemText, fileMark, markStyle } from "./marks";
import {
  singleClick,
  compactChars,
  folderCounts,
  serverFolderCounts,
  launcherNames,
  frameThumbnails,
  beside,
  hoverDelay,
  preferencesOpen
} from "./preferences";
import { artwork, requestArtwork } from "./artwork";
import { beginDrag, endDrag, moveDrag } from "./drag";

import { bandSelection, inCell } from "./rubber-band";
import type { Point } from "./rubber-band";
import type { Tab } from "./store";
import "./rubber-band.css";
import {
  Divider,
  autoColumns,
  fitColumns,
  columnMeasure,
  ColumnEditor,
  columnLabel,
  configureColumns,
  visibleColumns
} from "./columns";

const paneWidths = signal<number[]>([0, 0]);

// Compact view fills a column before moving right. Only the visible columns,
// one neighbour on either side and the focused column need live cells.
const initialCompact = { rows: 1, width: 180, first: 0, end: 1 };
export const compactLayout = signal([initialCompact, initialCompact]);

function measureCompact(pane: number): boolean {
  const server = bounds("explorer-server-columns-" + pane);
  const area = server || bounds("explorer-files-" + pane);
  if (!area || !area.height || !area.width) return false;
  const list = bounds((server ? "explorer-network-" : "explorer-list-") + pane);
  const width = Math.min(area.width, compactChars.value * 8 + displayedIcon(pane) + 24);
  const rows = Math.max(1, Math.floor((area.height - 16) / rowHeight(pane)));
  const offset = list ? Math.max(0, area.x - list.x) : 0;
  const first = Math.floor(offset / width);
  const end = Math.ceil((offset + area.width) / width);
  const old = compactLayout.value[pane];
  if (
    old.rows === rows &&
    old.width === width &&
    old.first === first &&
    old.end === end
  )
    return false;
  const next = [...compactLayout.value];
  next[pane] = { rows, width, first, end };
  compactLayout.value = next;
  return true;
}

export function compactWheel(
  pane: number,
  remote: boolean,
  event: WheelEvent
): boolean {
  if (
    paneTab(pane).viewMode !== "compact" ||
    event.ctrlKey ||
    event.altKey ||
    !event.deltaY ||
    Math.abs(event.deltaX) > Math.abs(event.deltaY)
  )
    return false;
  const id = (remote ? "explorer-server-columns-" : "explorer-files-") + pane;
  const area = bounds(id);
  const list = bounds((remote ? "explorer-network-" : "explorer-list-") + pane);
  if (!area || !list || list.width <= area.width) return false;
  return scrollTo(id, area.x - list.x + event.deltaY, null);
}

function compactTarget(
  pane: number,
  key: string,
  index: number,
  count: number
): number {
  const rows = compactLayout.value[pane].rows;
  if (key === "End") return count - 1;
  if (key === "Home" || index < 0) return 0;
  if (key === "ArrowUp") return Math.max(0, index - 1);
  if (key === "ArrowDown") return Math.min(count - 1, index + 1);
  if (key === "ArrowLeft" && index >= rows) return index - rows;
  if (key === "ArrowRight" && index + rows < count) return index + rows;
  const start = index - (index % rows);
  // Thunar leaves an adjacent boundary item for the arrow keys.
  if (key === "PageUp" && index > start + 1) return start;
  const last = Math.min(count, start + rows) - 1;
  if (key === "PageDown" && index < last - 1) return last;
  return index;
}

// An incomplete final icon row has no destination below its empty cells.
// Page movement, like vertical arrow movement, stays in the original column.
export function fileTarget(
  pane: number,
  key: string,
  index: number,
  count: number,
  columns: number,
  height: number,
  compact: boolean
): number {
  if (compact) return compactTarget(pane, key, index, count);
  if (key === "End") return count - 1;
  if (key === "Home" || index < 0) return 0;
  if (key === "ArrowLeft") return Math.max(0, index - 1);
  if (key === "ArrowRight") return Math.min(count - 1, index + 1);
  let distance = columns;
  if (key === "PageUp" || key === "PageDown") {
    const box = bounds("explorer-files-" + pane);
    distance *= Math.max(1, Math.floor((box ? box.height : height) / height));
  }
  const top = index % columns;
  if (key === "ArrowUp" || key === "PageUp") return Math.max(top, index - distance);
  const last = index + Math.floor((count - 1 - index) / columns) * columns;
  if (key === "ArrowDown" || key === "PageDown")
    return Math.min(last, index + distance);
  return index;
}

export function CompactList(props: {
  pane: number;
  id: string;
  count: number;
  focused: number;
  render: (index: number) => Element;
}): Element {
  const { rows, width, first, end } = compactLayout.value[props.pane];
  const count = Math.ceil(props.count / rows);
  const focusColumn = Math.floor(props.focused / rows);
  const columns: Element[] = [];
  function column(col: number): void {
    const cells: Element[] = [];
    for (let i = col * rows; i < Math.min(props.count, (col + 1) * rows); i++)
      cells.push(props.render(i));
    columns.push(
      <div
        key={"column-" + col}
        style={
          "position:absolute;top:0;left:" + col * width + "px;width:" + width + "px;"
        }
      >
        {cells}
      </div>
    );
  }
  if (focusColumn >= 0 && focusColumn < first - 1 && focusColumn < count)
    column(focusColumn);
  for (let col = Math.max(0, first - 1); col < Math.min(count, end + 1); col++)
    column(col);
  if (focusColumn > end && focusColumn < count) column(focusColumn);
  return (
    <div
      id={props.id}
      style={
        "position:relative;flex-shrink:0;width:" +
        count * width +
        "px;height:" +
        Math.min(rows, props.count) * rowHeight(props.pane) +
        "px;"
      }
    >
      {columns}
    </div>
  );
}

export function fileColumns(pane: number): number {
  const tab = paneTab(pane);
  if (tab.viewMode !== "icons") return 1;
  const itemWidth = beside.value
    ? 160 + iconSize(tab)
    : Math.max(104, ZOOM_LEVELS[tab.zoom] + 68);
  return Math.max(1, Math.floor(paneWidths.value[pane] / itemWidth));
}

export function mountedHeight(pane: number): number {
  return Math.max(48, iconSize(paneTab(pane)) + 16);
}
export function displayedIcon(pane: number): number {
  const tab = paneTab(pane);
  const size = iconSize(tab);
  const width = paneWidths.value[pane];
  if (!width || tab.viewMode !== "icons") return size;
  return Math.min(
    size,
    Math.max(16, Math.floor(width / fileColumns(pane)) - (beside.value ? 160 : 48))
  );
}
export function rowHeight(pane: number): number {
  const tab = paneTab(pane);
  return tab.viewMode === "icons" && !beside.value
    ? displayedIcon(pane) + 44
    : Math.max(22, displayedIcon(pane) + 8);
}

function rowId(pane: number, index: number): string {
  return "explorer-entry-" + pane + "-" + index;
}

export function revealFocus(): void {
  focus(rowId(activePane.value, currentTab().focus));
}

type MountedBand = {
  initial: boolean[];
  valid: () => boolean;
  restore: () => void;
  apply: (selected: boolean[], focus: number, shift: boolean) => void;
};
type Band = {
  mounted?: MountedBand;
  pane: number;
  tab: Tab;
  entries: Entry[];
  start: Point;
  dragging: boolean;
};
let band: Band | undefined;
export const outline = signal({ pane: -1, style: "" });

export function startBand(
  pane: number,
  index: number,
  event: PointerEvent,
  mounted?: MountedBand
): boolean {
  if (event.button !== 0 || event.pointerType === "touch") return false;
  const list = bounds((mounted ? "explorer-network-" : "explorer-list-") + pane);
  const tab = currentTab();
  if (list === undefined || !(mounted ? mounted.initial.length : tab.entries.length))
    return false;
  if (index >= 0) {
    const cell = bounds(rowId(pane, index));
    if (
      cell === undefined ||
      inCell(
        {
          width: cell.width,
          height: cell.height,
          columns: fileColumns(pane),
          icons: tab.viewMode === "icons" && !beside.value
        },
        event.clientX - cell.x,
        event.clientY - cell.y
      )
    )
      return false;
  }
  if (index < 0) resetClick();
  band = {
    mounted,
    pane,
    tab,
    entries: tab.entries,
    dragging: false,
    start: { x: event.clientX - list.x, y: event.clientY - list.y }
  };
  return true;
}

function applyBand(selected: boolean[], focus: number, anchor: number): void {
  const list = tabs.value.map((tab) => tab);
  list[active.value] = { ...currentTab(), selected, focus, anchor };
  tabs.value = list;
  selectTab(active.value);
}

function validBand(b: Band): boolean {
  const tab = currentTab();
  if (
    activePane.value !== b.pane ||
    tab.id !== b.tab.id ||
    tab.cwd !== b.tab.cwd ||
    tab.viewMode !== b.tab.viewMode ||
    tab.zoom !== b.tab.zoom
  )
    return false;
  if (b.mounted) return b.mounted.valid();
  // A watch retry can publish an unchanged directory during a drag. Check
  // the row identities once per new listing before reusing the selection.
  if (tab.entries === b.entries) return true;
  if (tab.entries.length !== b.entries.length) return false;
  for (let i = 0; i < b.entries.length; i++) {
    const before = b.entries[i];
    const after = tab.entries[i];
    if (
      before.id !== after.id ||
      before.revision !== after.revision ||
      before.path !== after.path ||
      before.name !== after.name ||
      before.kind !== after.kind
    )
      return false;
  }
  b.entries = tab.entries;
  return true;
}

export function finishBand(cancel: boolean): boolean {
  const b = band;
  if (b === undefined) return false;
  band = undefined;
  outline.value = { pane: -1, style: "" };
  if (cancel && validBand(b)) {
    if (b.mounted) b.mounted.restore();
    else applyBand(b.tab.selected, b.tab.focus, b.tab.anchor);
  }
  return b.dragging;
}

export function moveBand(event: PointerEvent): boolean {
  const b = band;
  if (b === undefined) return false;
  const area = bounds(
    (b.mounted && b.tab.viewMode === "compact"
      ? "explorer-server-columns-"
      : "explorer-files-") + b.pane
  );
  const list = bounds((b.mounted ? "explorer-network-" : "explorer-list-") + b.pane);
  if (!validBand(b) || area === undefined || list === undefined) {
    finishBand(false);
    endDrag();
    return true;
  }
  const end = {
    x: Math.max(area.x, Math.min(event.clientX, area.x + area.width - 1)) - list.x,
    y: Math.max(area.y, Math.min(event.clientY, area.y + area.height - 1)) - list.y
  };
  if (!b.dragging && Math.abs(end.x - b.start.x) + Math.abs(end.y - b.start.y) < 5)
    return false;
  resetClick();
  b.dragging = true;
  endDrag();
  const compact =
    b.tab.viewMode === "compact" ? compactLayout.value[b.pane] : undefined;
  const columns = fileColumns(b.pane);
  const result = bandSelection(
    {
      width: compact ? compact.width : list.width / columns,
      rows: compact?.rows,
      height:
        b.mounted && b.tab.viewMode === "list"
          ? mountedHeight(b.pane)
          : rowHeight(b.pane),
      columns,
      icons: b.tab.viewMode === "icons" && !beside.value
    },
    b.start,
    end,
    b.mounted ? b.mounted.initial : b.tab.selected,
    event.ctrlKey,
    event.shiftKey
  );
  const focus = result.focus < 0 ? b.tab.focus : result.focus;
  if (b.mounted) b.mounted.apply(result.selected, result.focus, event.shiftKey);
  else applyBand(result.selected, focus, event.shiftKey ? b.tab.anchor : result.focus);
  outline.value = {
    pane: b.pane,
    style:
      "left:" +
      result.left +
      "px;top:" +
      result.top +
      "px;width:" +
      result.width +
      "px;height:" +
      result.height +
      "px;"
  };
  return true;
}

function cancelPointer(): void {
  endDrag();
  finishBand(true);
}

function openEntry(index: number): void {
  const previous = currentTab();
  activate(index);
  // Opening a folder replaces the list, and an empty folder has no row to focus.
  if (previous.cwd !== currentTab().cwd) {
    focusFiles();
  }
}

let hover: { tab: Tab; row: number; due: number; select?: () => boolean } | undefined;
export function scheduleHover(
  pane: number,
  row: number,
  event: PointerEvent,
  select?: () => boolean
): boolean {
  if (
    singleClick.value &&
    hoverDelay.value &&
    pane === activePane.value &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    event.pointerType !== "touch"
  )
    hover = { tab: paneTab(pane), row, due: Date.now() + hoverDelay.value, select };
  return false;
}
export function cancelHover(row = -1): boolean {
  if (row < 0 || hover?.row === row) hover = undefined;
  return false;
}
function selectHovered(pane: number): boolean {
  if (!hover || pane !== activePane.value || Date.now() < hover.due) return false;
  const pending = hover;
  hover = undefined;
  if (
    pending.tab !== currentTab() ||
    !singleClick.value ||
    !hoverDelay.value ||
    preferencesOpen.value ||
    busy.value ||
    editingLocation.value ||
    menuIndex.value ||
    context.value ||
    dialog.value.kind ||
    band
  )
    return false;
  if (pending.select) return pending.select();
  if (pending.tab.selected[pending.row]) return false;
  clickRow(pending.row, false, false);
  return true;
}
function listKey(pane: number, event: KeyEvent): boolean {
  hover = undefined;
  if (event.key === "Escape" && band !== undefined) {
    cancelPointer();
    return true;
  }
  activatePane(pane);
  if (
    typeahead(event, currentTab().entries, currentTab().focus, (match) => {
      if (match < 0) clearSelection();
      else {
        clickRow(match, false, false);
        revealFocus();
      }
    })
  )
    return true;
  if (
    event.altKey ||
    (event.ctrlKey && (event.key === "PageUp" || event.key === "PageDown"))
  ) {
    return false;
  }
  const tab = currentTab();
  const entry = tab.entries[tab.focus];
  if (
    event.key === "ContextMenu" ||
    (!event.ctrlKey && event.shiftKey && event.key === "F10")
  ) {
    const row = bounds(rowId(pane, tab.focus));
    if (entry !== undefined && !tab.selected[tab.focus])
      clickRow(tab.focus, false, false);
    openContextMenu(
      row === undefined ? 24 : row.x + 24,
      row === undefined ? 24 : row.y + row.height,
      entry === undefined ? -1 : tab.focus
    );
    return true;
  }
  if (
    event.key === "Enter" &&
    event.ctrlKey &&
    entry !== undefined &&
    entry.kind === "dir"
  ) {
    if (tab.selected[tab.focus]) openSelectedFolders(false);
    else openFolderTab(entryPath(tab, entry));
    focusFiles();
    return true;
  }
  if (event.key === "Enter") {
    openEntry(currentTab().focus);
    return true;
  }
  if (event.key === " ") {
    if (event.shiftKey && tab.viewMode === "list") return true;
    if (event.shiftKey) clickRow(tab.focus, event.ctrlKey, true);
    else spaceToggle();
    return true;
  }
  if (entry && tab.viewMode === "list" && !event.ctrlKey && !event.shiftKey) {
    if (event.key === "ArrowRight" && canExpand(tab, entry)) {
      if (!entry.expanded) toggleExpanded(tab.focus);
      else if ((tab.entries[tab.focus + 1]?.depth ?? 0) > (entry.depth ?? 0)) {
        moveFocus(1, false, false);
        revealFocus();
      }
      return true;
    }
    if (event.key === "ArrowLeft") {
      if (entry.expanded) {
        toggleExpanded(tab.focus);
        return true;
      }
      if (entry.depth) {
        let index = tab.focus - 1;
        while (index > 0 && (tab.entries[index].depth ?? 0) >= entry.depth) index--;
        moveFocus(index - tab.focus, false, false);
        revealFocus();
        return true;
      }
    }
  }
  if (
    tab.viewMode === "list" &&
    (event.key === "ArrowLeft" || event.key === "ArrowRight")
  )
    return false;
  if (
    ![
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "PageUp",
      "PageDown",
      "Home",
      "End"
    ].includes(event.key)
  )
    return false;
  const target = fileTarget(
    pane,
    event.key,
    tab.focus,
    tab.entries.length,
    fileColumns(pane),
    rowHeight(pane),
    tab.viewMode === "compact"
  );
  moveFocus(target - tab.focus, event.shiftKey, event.ctrlKey);
  revealFocus();
  return true;
}

function selectEntry(pane: number, index: number, event: ClickEvent): boolean {
  // Captured pointer taps are handled on release; detail zero is keyboard activation.
  if (event.detail !== 0) {
    return true;
  }
  activatePane(pane);
  clickRow(index, event.ctrlKey, event.shiftKey);
  revealFocus();
  return true;
}

function releaseEntry(pane: number, index: number, event: PointerEvent): void {
  if (band !== undefined) {
    moveBand(event);
    if (finishBand(false)) return;
  }
  const clicked = endDrag();
  if (event.button !== 1 && (!clicked || event.button !== 0)) {
    return;
  }
  const box = bounds(rowId(pane, index));
  if (
    box === undefined ||
    event.clientX < box.x ||
    event.clientX >= box.x + box.width ||
    event.clientY < box.y ||
    event.clientY >= box.y + box.height
  ) {
    return;
  }
  activatePane(pane);
  const tab = currentTab();
  const entry = tab.entries[index];
  if (entry === undefined) {
    return;
  }
  const path = entryPath(tab, entry);
  if (event.button === 1) {
    if (entry.kind === "dir") {
      middleOpen(path);
      focusFiles();
    }
    return;
  }
  const plain = !event.ctrlKey && !event.shiftKey && !event.altKey;
  const repeat = repeatedClick(tab.id, pane, path, event);
  if (repeat) {
    // The first release already opened the file in single-click mode.
    if (!singleClick.value) openEntry(index);
    return;
  }
  clickRow(index, event.ctrlKey, event.shiftKey);
  revealFocus();
  if (plain && singleClick.value) openEntry(index);
}

// Measure the pane and its scrolling list once, before the artwork queue
// runs. The first directory page can then paint with its icons immediately.
export function tickFileList(pane: number): boolean {
  const area = bounds("explorer-files-" + pane);
  if (area === undefined) {
    clearCounts(pane);
    return false;
  }
  const hovered = selectHovered(pane);
  let resized = paneWidths.value[pane] !== area.width;
  if (resized) {
    const widths = paneWidths.value.map((value) => value);
    widths[pane] = area.width;
    paneWidths.value = widths;
  }
  const tab = paneTab(pane);
  if (tab.viewMode === "compact" && measureCompact(pane)) resized = true;
  if (!tab.entries.length && tab.viewMode === "list" && autoColumns.value) {
    const remote = bounds("explorer-network-" + pane);
    if (remote) {
      clearCounts(pane);
      const height = mountedHeight(pane);
      const first = Math.max(0, Math.floor((area.y - remote.y) / height));
      return (
        fitColumns(
          pane,
          tab,
          first,
          first + Math.ceil(area.height / height) + 1,
          iconSize(tab)
        ) ||
        resized ||
        hovered
      );
    }
  }
  if (tab.entries.length === 0 || area.height <= 0) {
    clearCounts(pane);
    return resized || hovered;
  }
  const list = bounds("explorer-list-" + pane);
  const offset = list === undefined ? 0 : Math.max(0, area.y - list.y);
  const height = rowHeight(pane);
  const columns = fileColumns(pane);
  const compact = tab.viewMode === "compact" ? compactLayout.value[pane] : undefined;
  const first = compact
    ? compact.first * compact.rows
    : Math.floor(offset / height) * columns;
  const end = Math.min(
    tab.entries.length,
    compact
      ? compact.end * compact.rows
      : Math.ceil((offset + area.height) / height) * columns
  );
  const size = iconSize(tab);
  for (let i = first; i < end; i++) {
    const entry = tab.entries[i];
    requestArtwork(
      entryPath(tab, entry),
      entry.revision === undefined ? "" + entry.modified : entry.revision,
      size,
      showThumbnail(entry)
    );
  }
  let count = false;
  if (
    (folderCounts.value || serverFolderCounts.value) &&
    tab.viewMode === "list" &&
    visibleColumns(pane, area.width).some((field) => field.id === 1)
  )
    count = tickCounts(
      pane,
      tab,
      first,
      end,
      folderCounts.value,
      serverFolderCounts.value
    );
  else clearCounts(pane);
  return fitColumns(pane, tab, first, end, size) || resized || hovered || count;
}

export function compactName(name: string): string {
  const end = offset(name, 0, compactChars.value, false);
  return end < name.length ? name.slice(0, end) + "…" : name;
}
export function detailText(
  entry: Entry,
  id: number,
  path: string,
  type: string
): string {
  let text = "";
  if (id === 1 && entry.kind !== "dir") text = formatSize(entry.size);
  if (id === 2) text = type;
  if (id === 3) text = modifiedLabel(entry.modified);
  if (id === 4 && entry.kind !== "dir") text = extension(entry.name).slice(1);
  if (id === 5) text = permissions(entry.mode);
  if (id === 6 && entry.kind !== "dir") text = "" + entry.size;
  if (id === 7) text = parentPath(path);
  if (id === 8 && entry.original !== undefined) text = entry.original;
  if (id === 9 && entry.uid !== undefined) text = entry.owner || "" + entry.uid;
  if (id === 10 && entry.gid !== undefined) text = entry.group || "" + entry.gid;
  if (id === 11) text = modifiedLabel(entry.accessed);
  if (id === 12) text = modifiedLabel(entry.changed);
  if (id === 15) text = modifiedLabel(entry.created);
  if (id === 14) text = modifiedLabel(entry.deleted);
  if (id === 13 && entry.links !== undefined) text = "" + entry.links;
  return text;
}
function EntryCell(props: { pane: number; index: number }): Element {
  const tab = paneTab(props.pane);
  const entry = tab.entries[props.index];
  const path = entryPath(tab, entry);
  const mark = fileMark(entry, path);
  const emblems = showEmblems.value ? mark.emblems : 0;
  const badges = emblemText(emblems, false);
  const size = displayedIcon(props.pane);
  const type = entryType(entry);
  const thumbnail = showThumbnail(entry);
  const revision = entry.revision === undefined ? "" + entry.modified : entry.revision;
  const image = artwork(path, revision, iconSize(tab), thumbnail);
  const label =
    image?.launcherName && launcherNames.value ? image.launcherName : entry.name;
  const mode =
    tab.viewMode === "list"
      ? ""
      : tab.viewMode === "icons" && !beside.value
        ? " icon"
        : " compact";
  const className =
    "explorer-row" +
    mode +
    (tab.selected[props.index] ? " selected" : "") +
    (tab.focus === props.index ? " focused" : "");
  const details: Element[] = [];
  const metrics: Element[] = [];
  const fields =
    tab.viewMode === "list"
      ? visibleColumns(props.pane, paneWidths.value[props.pane])
      : [{ id: 0, width: 100 }];
  for (let i = 0; i < fields.length; i++) {
    const id = fields[i].id;
    const style = "width:" + fields[i].width + "%;";
    if (id === 0) {
      if (autoColumns.value && tab.viewMode === "list")
        metrics.push(
          columnMeasure(props.pane, props.index, id, label + (entry.link ? " ↗" : ""))
        );
      details.push(
        <span
          className="explorer-cell-name"
          style={
            style + (entry.depth ? "padding-left:" + entry.depth * 16 + "px;" : "")
          }
        >
          {canExpand(tab, entry) ? (
            <button
              className="explorer-row-toggle"
              aria-label={(entry.expanded ? "Collapse " : "Expand ") + entry.name}
              aria-expanded={entry.expanded === true}
              tabIndex={-1}
              onPointerDown={() => true}
              onPointerUp={(event) => {
                if (event.button === 0) {
                  activatePane(props.pane);
                  toggleExpanded(props.index);
                  focusFiles();
                }
                return true;
              }}
              onClick={(event) => {
                if (event.detail > 0) return true;
                activatePane(props.pane);
                toggleExpanded(props.index);
                focusFiles();
                return true;
              }}
            >
              {entry.expanded ? "▾" : "▸"}
            </button>
          ) : tab.viewMode === "list" && expandable.value ? (
            <span className="explorer-indent" />
          ) : null}
          <span
            className={emblems ? "explorer-art marked" : "explorer-art"}
            style={
              "width:" +
              Math.max(size, badges.length * 12) +
              "px;height:" +
              size +
              "px;"
            }
            aria-hidden="true"
          >
            {image !== undefined && image.image !== undefined ? (
              <img
                style={
                  thumbnail && frameThumbnails.value
                    ? "border:1px solid var(--mui-divider);box-sizing:border-box;"
                    : ""
                }
                src={image.image}
                width={size}
                height={size}
              />
            ) : (
              <FileGlyph folder={entry.kind === "dir"} />
            )}
            {emblems ? <span className="explorer-emblems">{badges}</span> : null}
          </span>
          <span
            className="explorer-name"
            style={
              showHighlights.value ? markStyle(mark.foreground, mark.background) : ""
            }
          >
            {tab.viewMode === "compact" ? compactName(label) : label}
            {entry.link ? " ↗" : ""}
          </span>
        </span>
      );
      continue;
    }
    const text =
      id === 1 &&
      entry.kind === "dir" &&
      (folderCounts.value || serverFolderCounts.value)
        ? folderLabel(props.pane, path, revision)
        : detailText(entry, id, path, type);
    if (autoColumns.value)
      metrics.push(columnMeasure(props.pane, props.index, id, text));
    details.push(
      <span className="explorer-detail" style={style} title={text}>
        {dateFormat.value !== 3 &&
        (id === 3 || id === 11 || id === 12 || id === 14 || id === 15) &&
        paneWidths.value[props.pane] * fields[i].width < 13500
          ? text.slice(0, 10)
          : text}
      </span>
    );
  }
  return (
    <div
      id={rowId(props.pane, props.index)}
      key={(entry.id === undefined ? "" : entry.id) + path}
      className={className}
      role="option"
      tabIndex={-1}
      aria-label={label + ", " + type + emblemText(emblems, true)}
      aria-selected={tab.selected[props.index]}
      aria-posinset={props.index + 1}
      aria-setsize={tab.entries.length}
      title={entry.name + (entry.link ? " (link)" : "")}
      style={
        "height:" +
        rowHeight(props.pane) +
        "px;" +
        (tab.viewMode === "list" ? "" : "width:" + 100 / fileColumns(props.pane) + "%;")
      }
      onPointerEnter={(event) => scheduleHover(props.pane, props.index, event)}
      onPointerLeave={() => cancelHover(props.index)}
      onClick={(event) => selectEntry(props.pane, props.index, event)}
      pointerMiddle={true}
      onPointerDown={(event) => {
        hover = undefined;
        resetPrefix();
        activatePane(props.pane);
        startBand(props.pane, props.index, event);
        beginDrag(props.pane, props.index, event);
        return true;
      }}
      onPointerMove={(event) =>
        band === undefined ? moveDrag(event) : moveBand(event)
      }
      onPointerUp={(event) => releaseEntry(props.pane, props.index, event)}
      onPointerCancel={cancelPointer}
      onContextMenu={(event) => {
        activatePane(props.pane);
        if (!currentTab().selected[props.index]) {
          clickRow(props.index, false, false);
        }
        openContextMenu(event.clientX, event.clientY, props.index);
        return true;
      }}
    >
      {details}
      {metrics.length ? (
        <div
          style="position:absolute;width:0;height:0;overflow:hidden"
          aria-hidden="true"
        >
          {metrics}
        </div>
      ) : null}
    </div>
  );
}

export function detailColumns(pane: number, mounted = false) {
  const width = paneWidths.value[pane];
  const fields = visibleColumns(pane, mounted ? width - 138 : width);
  if (!mounted) return fields;
  // Keep filenames readable beside the selection and rename controls.
  const narrow = width > 0 && width < 510;
  const reduced = fields.filter(({ id }) =>
    narrow ? id === 0 || id === 1 : [8, 13, 14].indexOf(id) < 0
  );
  let total = 0;
  for (const field of reduced) total += field.width;
  return reduced.map((field) => ({
    ...field,
    width: (field.width * 100) / total
  }));
}
export function detailHeader(pane: number, mounted = false): Element {
  const tab = paneTab(pane);
  const headers: Element[] = [];
  const modes: SortMode[] = [
    "name",
    "size",
    "type",
    "modified",
    "extension",
    "permissions",
    "size",
    "location",
    "original",
    "owner",
    "group",
    "accessed",
    "changed",
    "links",
    "deleted",
    "created"
  ];
  const fields = detailColumns(pane, mounted);
  for (let i = 0; tab.viewMode === "list" && i < fields.length; i++) {
    const field = fields[i];
    const mode = modes[field.id];
    const label = columnLabel(field.id);
    const sorted = mode === tab.sortMode;
    headers.push(
      <div className="explorer-heading" style={"width:" + field.width + "%;"}>
        <button
          className="explorer-header-cell"
          aria-pressed={sorted}
          aria-label={
            "Sort by " +
            label +
            (sorted ? (tab.sortReverse ? ", descending" : ", ascending") : "")
          }
          title={label + " · Right-click to configure columns"}
          onClick={() => {
            activatePane(pane);
            setSortMode(mode);
          }}
        >
          {label}
          {sorted ? (tab.sortReverse ? " ↓" : " ↑") : ""}
        </button>
        {!autoColumns.value && i + 1 < fields.length ? (
          <Divider
            pane={pane}
            id={field.id}
            rightId={fields[i + 1].id}
            percent={field.width}
            inset={mounted ? 130 : 20}
          />
        ) : null}
      </div>
    );
  }
  return (
    <div
      className={mounted ? "explorer-header server-header" : "explorer-header"}
      when={tab.viewMode === "list"}
      onContextMenu={() => {
        activatePane(pane);
        configureColumns();
        return true;
      }}
    >
      {headers}
    </div>
  );
}
export function FileList(props: { pane: number }): Element {
  const pane = props.pane;
  const tab = paneTab(pane);
  const columns = fileColumns(pane);
  return (
    <div className="explorer-fileview">
      <ColumnEditor pane={pane} />
      {detailHeader(pane)}
      <div
        id={"explorer-files-" + pane}
        key={tab.id + ":" + tab.cwd}
        className="explorer-rows"
        role="listbox"
        aria-label={"Files in " + tab.cwd}
        aria-multiselectable="true"
        aria-busy={tab.directory !== undefined && tab.directory.loading}
        tabIndex={0}
        onPointerDown={(event) => {
          resetPrefix();
          activatePane(pane);
          const capture = startBand(pane, -1, event);
          if (event.button === 0 && !event.ctrlKey && !event.shiftKey) clearSelection();
          return capture;
        }}
        onPointerMove={moveBand}
        onPointerUp={(event) => {
          moveBand(event);
          finishBand(false);
        }}
        onPointerCancel={cancelPointer}
        onWheel={(event) => compactWheel(pane, false, event)}
        onKeyDown={(event) => listKey(pane, event)}
        onContextMenu={(event) => {
          activatePane(pane);
          openContextMenu(event.clientX, event.clientY, -1);
          return true;
        }}
      >
        <p
          className="explorer-empty"
          when={
            tab.entries.length === 0 &&
            !(tab.directory !== undefined && tab.directory.loading)
          }
        >
          {tab.searching ? "No matching files" : "No items"}
        </p>
        {tab.viewMode === "compact" ? (
          <CompactList
            pane={pane}
            id={"explorer-list-" + pane}
            count={tab.entries.length}
            focused={tab.focus}
            render={(index) => <EntryCell pane={pane} index={index} />}
          />
        ) : (
          <VirtualList
            id={"explorer-list-" + pane}
            count={() => Math.ceil(paneTab(pane).entries.length / columns)}
            rowHeight={rowHeight(pane)}
            retain={() => [Math.floor(paneTab(pane).focus / columns)]}
            rowKey={(row) => {
              const entry = paneTab(pane).entries[row * columns];
              return entry === undefined
                ? "empty"
                : (entry.id === undefined ? "" : entry.id) +
                    ":" +
                    entryPath(paneTab(pane), entry);
            }}
            render={(row) => {
              const cells: Element[] = [];
              for (
                let i = row * columns;
                i < paneTab(pane).entries.length && i < (row + 1) * columns;
                i++
              ) {
                cells.push(<EntryCell pane={pane} index={i} />);
              }
              return <div className="explorer-grid-row">{cells}</div>;
            }}
          />
        )}
        <div
          className="explorer-rubber-band"
          aria-hidden="true"
          when={outline.value.pane === pane}
          style={outline.value.style}
        />
      </div>
    </div>
  );
}

export function FileGlyph(props: { folder: boolean }): Element {
  return props.folder ? (
    <span className="explorer-folder-glyph">
      <span className="explorer-folder-tab" />
      <span className="explorer-folder-front" />
    </span>
  ) : (
    <span className="explorer-file-glyph">
      <span className="explorer-file-line" />
      <span className="explorer-file-line" />
    </span>
  );
}
