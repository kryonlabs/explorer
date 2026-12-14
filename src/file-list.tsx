import { bounds, focus, localTime, signal } from "ziran";
import type { ClickEvent, Element, KeyEvent, PointerEvent } from "ziran";
import { VirtualList } from "ziran/ui/virtual-list";
import { entryType, formatSize, toLower } from "./model";
import type { SortMode } from "./model";
import {
  activate,
  clickRow,
  currentTab,
  entryPath,
  moveFocus,
  openContextMenu,
  setSortMode,
  spaceToggle,
  ZOOM_LEVELS
} from "./store";
import { activatePane, activePane, focusFiles, paneTab } from "./navigation";
import { artwork, requestArtwork } from "./artwork";
import { beginDrag, endDrag, moveDrag } from "./drag";

const paneWidths = signal<number[]>([0, 0]);

export function fileColumns(pane: number): number {
  const tab = paneTab(pane);
  if (tab.viewMode === "list") {
    return 1;
  }
  const width = paneWidths.value[pane];
  const itemWidth =
    tab.viewMode === "compact" ? 180 : Math.max(104, ZOOM_LEVELS[tab.zoom] + 68);
  return Math.max(1, Math.floor(width / itemWidth));
}

function rowHeight(pane: number): number {
  const tab = paneTab(pane);
  return tab.viewMode === "icons" ? ZOOM_LEVELS[tab.zoom] + 44 : 28;
}

function rowId(pane: number, index: number): string {
  return "explorer-entry-" + pane + "-" + index;
}

export function revealFocus(): void {
  focus(rowId(activePane.value, currentTab().focus));
}

let typing = { tab: "", folder: "", search: "", prefix: "", at: 0 };
let lastClick = { tab: "", path: "", pane: -1, at: -1000 };

function selectByPrefix(key: string): void {
  const tab = currentTab();
  const now = Date.now();
  const continuing =
    typing.tab === tab.id &&
    typing.folder === tab.cwd &&
    typing.search === tab.searchQuery &&
    now >= typing.at &&
    now - typing.at <= 900;

  // A repeated initial cycles through matches. Refining a prefix keeps the
  // current item selected if it still matches, even after the list wraps.
  const letter = toLower(key);
  const cycle = !continuing || typing.prefix === "" || typing.prefix === letter;
  const prefix = cycle ? letter : typing.prefix + letter;
  typing = { tab: tab.id, folder: tab.cwd, search: tab.searchQuery, prefix, at: now };
  const count = tab.entries.length;
  const start = tab.focus + (cycle ? 1 : 0);
  for (let step = 0; step < count; step++) {
    const index = (start + step) % count;
    if (toLower(tab.entries[index].name.slice(0, prefix.length)) === prefix) {
      clickRow(index, false, false);
      revealFocus();
      return;
    }
  }
}

function openEntry(index: number): void {
  const previous = currentTab();
  activate(index);
  // Opening a folder replaces the list, and an empty folder has no row to focus.
  if (previous.cwd !== currentTab().cwd) {
    focusFiles();
  }
}

function listKey(pane: number, event: KeyEvent): boolean {
  activatePane(pane);
  if (!event.altKey && !event.ctrlKey && event.key.length === 1 && event.key !== " ") {
    selectByPrefix(event.key);
    return true;
  }
  if (event.key !== "Shift") {
    typing.prefix = "";
  }
  const columns = fileColumns(pane);
  const box = bounds("explorer-files-" + pane);
  const page = Math.max(
    columns,
    Math.floor((box === undefined ? 300 : box.height) / rowHeight(pane)) * columns
  );
  let delta = 0;
  if (
    event.altKey ||
    (event.ctrlKey && (event.key === "PageUp" || event.key === "PageDown"))
  ) {
    return false;
  }
  if (event.key === "Enter") {
    openEntry(currentTab().focus);
    return true;
  }
  if (event.key === " ") {
    spaceToggle();
    return true;
  }
  if (event.key === "ArrowDown") {
    delta = columns;
  } else if (event.key === "ArrowUp") {
    delta = -columns;
  } else if (event.key === "ArrowLeft") {
    delta = -1;
  } else if (event.key === "ArrowRight") {
    delta = 1;
  } else if (event.key === "PageDown") {
    delta = page;
  } else if (event.key === "PageUp") {
    delta = -page;
  } else if (event.key === "Home") {
    delta = -currentTab().entries.length;
  } else if (event.key === "End") {
    delta = currentTab().entries.length;
  }
  if (delta !== 0) {
    moveFocus(delta, event.shiftKey, event.ctrlKey);
    revealFocus();
    return true;
  }
  return false;
}

export function modifiedLabel(seconds: number | undefined): string {
  if (seconds === undefined || seconds <= 0) {
    return "";
  }
  const value = localTime(seconds);
  return (
    value.year +
    "-" +
    twoDigits(value.month) +
    "-" +
    twoDigits(value.day) +
    " " +
    twoDigits(value.hour) +
    ":" +
    twoDigits(value.minute)
  );
}

function twoDigits(value: number): string {
  return value < 10 ? "0" + value : "" + value;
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
  if (!endDrag() || event.button !== 0) {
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
  const now = Date.now();
  const plain = !event.ctrlKey && !event.shiftKey;
  const repeat =
    plain &&
    lastClick.tab === tab.id &&
    lastClick.pane === pane &&
    lastClick.path === path &&
    now >= lastClick.at &&
    now - lastClick.at < 500;
  lastClick = { tab: tab.id, path, pane, at: plain && !repeat ? now : -1000 };
  if (repeat) {
    openEntry(index);
  } else {
    clickRow(index, event.ctrlKey, event.shiftKey);
    revealFocus();
  }
}

// Measure the pane and its scrolling list once, before the artwork queue
// runs. The first directory page can then paint with its icons immediately.
export function tickFileList(pane: number): boolean {
  const area = bounds("explorer-files-" + pane);
  if (area === undefined) {
    return false;
  }
  const resized = paneWidths.value[pane] !== area.width;
  if (resized) {
    const widths = paneWidths.value.map((value) => value);
    widths[pane] = area.width;
    paneWidths.value = widths;
  }
  const tab = paneTab(pane);
  if (tab.entries.length === 0 || area.height <= 0) {
    return resized;
  }
  const list = bounds("explorer-list-" + pane);
  const offset = list === undefined ? 0 : Math.max(0, area.y - list.y);
  const height = rowHeight(pane);
  const columns = fileColumns(pane);
  const first = Math.floor(offset / height) * columns;
  const end = Math.min(
    tab.entries.length,
    Math.ceil((offset + area.height) / height) * columns
  );
  const size = tab.viewMode === "icons" ? ZOOM_LEVELS[tab.zoom] : 20;
  for (let i = first; i < end; i++) {
    const entry = tab.entries[i];
    requestArtwork(
      entryPath(tab, entry),
      entry.revision === undefined ? "" + entry.modified : entry.revision,
      size,
      tab.viewMode === "icons" && entryType(entry) === "Image"
    );
  }
  return resized;
}

function EntryCell(props: { pane: number; index: number }): Element {
  const tab = paneTab(props.pane);
  const entry = tab.entries[props.index];
  const path = entryPath(tab, entry);
  const size = tab.viewMode === "icons" ? ZOOM_LEVELS[tab.zoom] : 20;
  const type = entryType(entry);
  const thumbnail = tab.viewMode === "icons" && type === "Image";
  const revision = entry.revision === undefined ? "" + entry.modified : entry.revision;
  const image = artwork(path, revision, size, thumbnail);
  const mode =
    tab.viewMode === "list" ? "" : tab.viewMode === "icons" ? " icon" : " compact";
  const className =
    "explorer-row" +
    mode +
    (tab.selected[props.index] ? " selected" : "") +
    (tab.focus === props.index ? " focused" : "");
  const details: Element[] = [];
  if (tab.viewMode === "list") {
    const modified = modifiedLabel(entry.modified);
    details.push(
      <span className="explorer-cell-size">
        {entry.kind === "dir" ? "" : formatSize(entry.size)}
      </span>
    );
    details.push(
      <span className="explorer-cell-type" title={type}>
        {type}
      </span>
    );
    details.push(
      <span className="explorer-cell-modified" title={modified}>
        {paneWidths.value[props.pane] < 560 ? modified.slice(0, 10) : modified}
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
      aria-label={entry.name + ", " + type}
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
      onClick={(event) => selectEntry(props.pane, props.index, event)}
      onPointerDown={(event) => beginDrag(props.pane, props.index, event)}
      onPointerMove={moveDrag}
      onPointerUp={(event) => releaseEntry(props.pane, props.index, event)}
      onPointerCancel={endDrag}
      onContextMenu={(event) => {
        activatePane(props.pane);
        if (!currentTab().selected[props.index]) {
          clickRow(props.index, false, false);
        }
        openContextMenu(event.clientX, event.clientY, props.index);
        return true;
      }}
    >
      <span className="explorer-cell-name">
        <span
          className="explorer-art"
          style={"width:" + size + "px;height:" + size + "px;"}
          aria-hidden="true"
        >
          {image !== undefined && image.image !== undefined ? (
            <img src={image.image} width={size} height={size} />
          ) : entry.kind === "dir" ? (
            <span className="explorer-folder-glyph">
              <span className="explorer-folder-tab" />
              <span className="explorer-folder-front" />
            </span>
          ) : (
            <span className="explorer-file-glyph">
              <span className="explorer-file-line" />
              <span className="explorer-file-line" />
            </span>
          )}
        </span>
        <span className="explorer-name">
          {entry.name}
          {entry.link ? " ↗" : ""}
        </span>
      </span>
      {details}
    </div>
  );
}

export function FileList(props: { pane: number }): Element {
  const pane = props.pane;
  const tab = paneTab(pane);
  const columns = fileColumns(pane);
  const headers: Element[] = [];
  const modes: SortMode[] = ["name", "size", "type", "modified"];
  const labels = ["Name", "Size", "Type", "Modified"];
  for (let i = 0; tab.viewMode === "list" && i < modes.length; i++) {
    const mode = modes[i];
    const column = i;
    headers.push(
      <button
        className={"explorer-header-cell " + mode}
        aria-pressed={tab.sortMode === mode}
        aria-label={
          "Sort by " +
          labels[i] +
          (tab.sortMode === mode
            ? tab.sortReverse
              ? ", descending"
              : ", ascending"
            : "")
        }
        onClick={() => {
          activatePane(pane);
          if (column === 0) {
            setSortMode("name");
          } else if (column === 1) {
            setSortMode("size");
          } else if (column === 2) {
            setSortMode("type");
          } else {
            setSortMode("modified");
          }
        }}
      >
        {labels[i]}
        {tab.sortMode === mode ? (tab.sortReverse ? " ↓" : " ↑") : ""}
      </button>
    );
  }
  return (
    <div className="explorer-fileview">
      <div className="explorer-header" when={tab.viewMode === "list"}>
        {headers}
      </div>
      <div
        id={"explorer-files-" + pane}
        key={tab.id + ":" + tab.cwd}
        className="explorer-rows"
        role="listbox"
        aria-label={"Files in " + tab.cwd}
        aria-multiselectable="true"
        aria-busy={tab.directory !== undefined && tab.directory.loading}
        tabIndex={0}
        onPointerDown={() => {
          typing.prefix = "";
          activatePane(pane);
          return false;
        }}
        onKeyDown={(event) => listKey(pane, event)}
        onContextMenu={(event) => {
          activatePane(pane);
          openContextMenu(event.clientX, event.clientY, -1);
          return true;
        }}
      >
        <p className="explorer-empty" when={tab.entries.length === 0}>
          {tab.directory !== undefined && tab.directory.loading
            ? "Loading folder…"
            : tab.searching
              ? "No matching files"
              : "No items"}
        </p>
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
      </div>
    </div>
  );
}
