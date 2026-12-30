import { file_art, file_label, file_hit } from "./file-view.c";
import { themePicture } from "./sidebar-icon";
import { typeahead, resetPrefix } from "./typeahead";
import { routeDrop } from "./drag";
import { repeatedClick, resetClick } from "./click";
import {
  outline,
  startBand,
  moveBand,
  finishBand,
  displayedIcon,
  mountedHeight,
  compactName,
  compactLayout,
  fileTarget,
  compactWheel,
  CompactList,
  scheduleHover,
  cancelHover,
  detailHeader,
  detailColumns,
  detailText,
  fileColumns,
  iconColumnWidth,
  FileGlyph,
  rowHeight
} from "./file-list";
import {
  serverFolderCounts,
  singleClick,
  beside,
  frameThumbnails
} from "./preferences";
import { VirtualList } from "ziran/ui/virtual-list";
import type { NetworkLocation } from "ziran/desktop/desktop";
import { bounds, focus } from "ziran";
import type { Element, KeyEvent } from "ziran";
import { desktopCapabilities } from "ziran/desktop/desktop";
import {
  activatePane,
  focusFiles,
  activePane,
  paneTab,
  split,
  transferToOtherPane,
  middleWindow,
  openFolderWindow
} from "./navigation";
import { entryType, serverThumbnails, thumbnails, showThumbnail } from "./model";
import { serverCount, serverEntry, serverThumbnail } from "./server-preview";
import { autoColumns, ColumnEditor, columnMeasure } from "./columns";
import { selectRemote, mountedParents, virtualName, reload, userFolder } from "./store";
import { connectServer, deviceBusy } from "./devices";
import {
  networkAction,
  remoteMenu,
  remoteCommand,
  downloadFiles,
  markLocations,
  selectedLocations,
  remoteName,
  newFolderHere,
  newFileHere,
  pasteHere,
  discovery,
  networkListing,
  networkRows,
  openLocation,
  openRemoteTab,
  openServerItems,
  stopRemoteSearch,
  stopDiscovery
} from "./network";
function navigateRows(
  pane: number,
  rows: NetworkLocation[],
  columns: number,
  event: KeyEvent
): boolean {
  cancelHover();
  if (event.key === "Escape" && finishBand(true)) return true;
  if (!rows.length) return false;
  const key = event.key;
  activatePane(pane);
  const focused = paneTab(pane).remote?.focus;
  let index = rows.findIndex((row) => row.uri === focused);
  if (
    typeahead(event, rows, index, (match) => {
      if (match < 0) markLocations(rows, "none");
      else {
        markLocations(rows, "row", match);
        focus("network-item-" + pane + "-" + match);
      }
    })
  )
    return true;
  if (event.altKey) return false;
  if (key === "ContextMenu" || (!event.ctrlKey && event.shiftKey && key === "F10")) {
    const tab = paneTab(pane);
    if (!mountedParents[tab.cwd]) return false;
    if (index >= 0 && !tab.remote?.selected[rows[index].uri])
      markLocations(rows, "row", index);
    const row =
      bounds("network-item-" + pane + "-" + index) || bounds("explorer-files-" + pane);
    remoteMenu(pane, row ? row.x + 24 : 24, row ? row.y + 24 : 24, index);
    return true;
  }
  if (event.ctrlKey && (key === "PageUp" || key === "PageDown")) return false;
  const horizontal = key === "ArrowLeft" || key === "ArrowRight";
  const details = paneTab(pane).viewMode === "list";
  if (horizontal && details) return false;
  if (details && key === " " && event.shiftKey) return true;
  if (
    [
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
      "Home",
      "End",
      "PageUp",
      "PageDown",
      " ",
      "Enter"
    ].indexOf(key) < 0
  )
    return false;
  if (key === "Enter") {
    const tab = paneTab(pane);
    const selected =
      index < 0
        ? selectedLocations(tab, rows).length > 0
        : tab.remote?.selected[rows[index].uri];
    if (selected && mountedParents[tab.cwd]) {
      const tabs =
        event.ctrlKey && (index < 0 || rows[index].browse || rows[index].link);
      remoteCommand(pane, tabs ? "openTab" : "open");
    } else if (index < 0) return false;
    else if (event.ctrlKey && (rows[index].browse || rows[index].link))
      openRemoteTab(rows[index], tab.cwd);
    else openLocation(rows[index]);
    if (paneTab(pane).id !== tab.id || paneTab(pane).cwd !== tab.cwd) focusFiles();
    return true;
  }
  const tab = paneTab(pane);
  const mounted = !!mountedParents[tab.cwd];
  index = fileTarget(
    pane,
    key,
    index,
    rows.length,
    columns,
    mounted ? (details ? mountedHeight(pane) : rowHeight(pane)) : 48,
    mounted && tab.viewMode === "compact"
  );
  markLocations(
    rows,
    event.ctrlKey && key !== " " ? "focus" : "row",
    index,
    event.ctrlKey || key === " ",
    event.shiftKey
  );
  focus("network-item-" + pane + "-" + index);
  return true;
}
export function visibleServerItems(): NetworkLocation[] {
  const visible: NetworkLocation[] = [];
  const photos = serverThumbnails.value && thumbnails.value;
  if (!photos && !serverFolderCounts.value) return visible;
  for (const pane of split.value ? [activePane.value, 1 - activePane.value] : [0]) {
    const tab = paneTab(pane);
    if (!mountedParents[tab.cwd]) continue;
    const count =
      serverFolderCounts.value &&
      tab.viewMode === "list" &&
      detailColumns(pane, true).some((field) => field.id === 1);
    if (!photos && !count) continue;
    const list = bounds("explorer-network-" + pane);
    const area = bounds("explorer-files-" + pane);
    if (!list || !area) continue;
    const rows = networkRows(pane, tab, networkListing(tab.cwd));
    const height = tab.viewMode === "list" ? mountedHeight(pane) : rowHeight(pane);
    const columns = fileColumns(pane);
    const compact = tab.viewMode === "compact" ? compactLayout.value[pane] : undefined;
    const first = compact
      ? compact.first * compact.rows
      : Math.max(0, Math.floor((area.y - list.y) / height)) * columns;
    const end = Math.min(
      rows.length,
      compact
        ? compact.end * compact.rows
        : Math.ceil((area.y + area.height - list.y) / height) * columns
    );
    for (let i = first; i < end && visible.length < 48; i++) {
      const item = rows[i];
      if (
        !item.link &&
        (item.file ? photos && showThumbnail(serverEntry(item)) : count)
      )
        visible.push(item);
    }
  }
  return visible;
}
export function Network(props: { pane: number }): Element {
  const tab = paneTab(props.pane);
  const path = tab.cwd;
  const search = tab.search;
  const results = search?.remote;
  const listing = results || networkListing(path);
  const mounted = !!mountedParents[path];
  const working = !!networkAction.value || !!discovery.value;
  const available = desktopCapabilities().network;
  const rows = networkRows(props.pane, paneTab(props.pane), listing);
  const selected = selectedLocations(tab, rows);
  const grid = mounted && tab.viewMode !== "list";
  const compact = mounted && tab.viewMode === "compact";
  const columns = grid ? fileColumns(props.pane) : 1;
  const height = grid
    ? rowHeight(props.pane)
    : mounted
      ? mountedHeight(props.pane)
      : 48;
  const focused = tab.remote
    ? rows.findIndex((item) => item.uri === tab.remote?.focus)
    : -1;
  return (
    <div
      key={path}
      className="explorer-storage"
      id={"explorer-files-" + props.pane}
      tabIndex={0}
      aria-label="Network"
      onPointerDown={(event) => {
        if (
          !mounted ||
          pressedUri ||
          event.button !== 0 ||
          event.pointerType === "touch"
        )
          return false;
        const list = bounds("explorer-network-" + props.pane);
        if (!list || event.clientY < list.y) return false;
        activatePane(props.pane);
        cancelHover();
        resetPrefix();
        const before = tab.remote || { selected: {}, focus: "", anchor: "" };
        const captured = startBand(props.pane, -1, event, {
          initial: rows.map((item) => !!tab.remote?.selected[item.uri]),
          valid: () =>
            networkRows(props.pane, paneTab(props.pane), networkListing(path)) === rows,
          restore: () => selectRemote(before),
          apply: (marks, index, shift) => {
            const selected: Record<string, boolean> = {};
            for (let i = 0; i < marks.length; i++)
              if (marks[i]) selected[rows[i].uri] = true;
            const focus = index < 0 ? before.focus : rows[index].uri;
            selectRemote({ selected, focus, anchor: shift ? before.anchor : focus });
          }
        });
        if (captured && !event.ctrlKey && !event.shiftKey) markLocations(rows, "none");
        return captured;
      }}
      onPointerMove={moveBand}
      onPointerCancel={() => finishBand(true)}
      onPointerUp={(event) => {
        moveBand(event);
        finishBand(false);
      }}
      onContextMenu={(event) => {
        if (!mounted) return false;
        activatePane(props.pane);
        markLocations(rows, "none");
        remoteMenu(props.pane, event.clientX, event.clientY, -1);
        return true;
      }}
      onKeyDown={(event) => navigateRows(props.pane, rows, columns, event)}
    >
      <h2>
        {results
          ? tab.searchQuery + " · " + rows.length + " matches"
          : virtualName(path)}
      </h2>
      <div className="explorer-storage-row">
        <button
          when={!mounted}
          disabled={!desktopCapabilities().devices || deviceBusy.value}
          onClick={() => {
            activatePane(props.pane);
            connectServer();
          }}
        >
          Connect to Server…
        </button>
        <button
          when={
            !results && available && !networkAction.value && discovery.value !== path
          }
          onClick={() => {
            activatePane(props.pane);
            reload();
          }}
        >
          Refresh
        </button>
        <button
          when={mounted}
          disabled={working}
          onClick={() => {
            activatePane(props.pane);
            newFolderHere();
          }}
        >
          New folder
        </button>
        <button
          when={mounted}
          disabled={working}
          onClick={() => {
            activatePane(props.pane);
            newFileHere();
          }}
        >
          New file
        </button>
        <button
          when={mounted}
          disabled={!!discovery.value}
          onClick={() => {
            activatePane(props.pane);
            pasteHere();
          }}
        >
          Paste files
        </button>
        <button when={!!networkAction.value} onClick={stopDiscovery}>
          Cancel operation
        </button>
        <button
          when={!!results && !!search && search.head < search.pending.length}
          onClick={() => {
            activatePane(props.pane);
            stopRemoteSearch();
          }}
        >
          Stop search
        </button>
        <button
          when={!!results}
          onClick={() => {
            activatePane(props.pane);
            reload();
          }}
        >
          Close search
        </button>
        <button when={!results && discovery.value === path} onClick={stopDiscovery}>
          Stop discovery
        </button>
      </div>
      <div className="explorer-storage-row" style="flex-wrap:wrap" when={mounted}>
        <span>{selected.length + " selected"}</span>
        <button
          disabled={!!discovery.value || !selected.length}
          onClick={() => {
            activatePane(props.pane);
            downloadFiles(selected, userFolder("DOWNLOAD", "Downloads"));
          }}
        >
          Download
        </button>
        <button
          when={split.value}
          disabled={!!discovery.value || !selected.length}
          onClick={() => {
            activatePane(props.pane);
            transferToOtherPane(false);
          }}
        >
          Copy to other pane
        </button>
      </div>
      {mounted ? <ColumnEditor pane={props.pane} /> : null}
      {mounted && !grid ? detailHeader(props.pane, true) : null}
      <div
        id={compact ? "explorer-server-columns-" + props.pane : ""}
        onWheel={(event) => compact && compactWheel(props.pane, true, event)}
        style={
          compact
            ? "position:relative;flex:1;min-height:0;overflow:auto;"
            : "position:relative;flex-shrink:0"
        }
      >
        {compact ? (
          <CompactList
            pane={props.pane}
            id={"explorer-network-" + props.pane}
            count={rows.length}
            focused={focused}
            render={(index) => (
              <NetworkRow
                pane={props.pane}
                item={rows[index]}
                mounted={mounted}
                index={index}
                rows={rows}
                grid={grid}
                height={height}
              />
            )}
          />
        ) : (
          <VirtualList
            id={"explorer-network-" + props.pane}
            count={() => Math.ceil(rows.length / columns)}
            rowHeight={height}
            retain={() => (focused < 0 ? [] : [Math.floor(focused / columns)])}
            rowKey={(row) => rows[row * columns].uri}
            render={(row) => {
              const cells: Element[] = [];
              for (
                let i = row * columns;
                i < rows.length && i < (row + 1) * columns;
                i++
              ) {
                cells.push(
                  <NetworkRow
                    pane={props.pane}
                    item={rows[i]}
                    mounted={mounted}
                    index={i}
                    rows={rows}
                    grid={grid}
                    height={height}
                  />
                );
              }
              return <div className="explorer-grid-row">{cells}</div>;
            }}
          />
        )}
        <div
          className="explorer-rubber-band"
          aria-hidden="true"
          when={outline.value.pane === props.pane}
          style={outline.value.style}
        />
      </div>
      <p when={!available}>Network browsing requires desktop filesystem access.</p>
      <p when={!!listing && !!listing.message}>{listing ? listing.message : ""}</p>
      <p
        when={
          !!listing &&
          !listing.message &&
          rows.length === 0 &&
          discovery.value !== path &&
          (!search || search.head >= search.pending.length)
        }
      >
        {results
          ? "No matching items."
          : mountedParents[path]
            ? "This folder is empty."
            : "No network locations found."}
      </p>
    </div>
  );
}

let pressedUri = "";
let pressX = 0;
let pressY = 0;
let dragged = false;
function NetworkRow(props: {
  pane: number;
  item: NetworkLocation;
  rows: NetworkLocation[];
  index: number;
  mounted: boolean;
  grid: boolean;
  height: number;
}): Element {
  const item = props.item;
  const tab = paneTab(props.pane);
  const state = tab.remote;
  const size = displayedIcon(props.pane);
  const label = resultLabel(props.pane, item) + (item.link ? " ↗" : "");
  const mode = tab.viewMode === "icons" && !beside.value ? " icon" : " compact";
  const marked = !!state && state.selected[item.uri] === true;
  const mounted = props.mounted;
  const image = mounted && item.file ? serverThumbnail(item) : undefined;
  const thumbSize = size;
  const picture =
    image !== undefined ? (
      <img
        src={image}
        width={thumbSize}
        height={thumbSize}
        style={
          frameThumbnails.value
            ? "border:1px solid var(--mui-divider);box-sizing:border-box;"
            : ""
        }
      />
    ) : desktopCapabilities().icons ? (
      themePicture(networkIcon(item), size)
    ) : null;
  const details: Element[] = [];
  if (mounted && !props.grid) {
    const entry = serverEntry(item);
    const path = item.uri.endsWith("/") ? item.uri.slice(0, -1) : item.uri;
    const type = entryType(entry);
    const metrics: Element[] = [];
    for (const field of detailColumns(props.pane, true)) {
      const text =
        field.id === 0
          ? label
          : item.link && (field.id === 1 || field.id === 6)
            ? ""
            : field.id === 1 && !item.file && serverFolderCounts.value
              ? serverCount(item)
              : detailText(entry, field.id, path, type);
      if (autoColumns.value)
        metrics.push(columnMeasure(props.pane, props.index, field.id, text));
      details.push(
        <span
          className={field.id === 0 ? "explorer-cell-name" : "explorer-detail"}
          style={"width:" + field.width + "%;"}
          title={text}
        >
          {field.id === 0
            ? file_art(props.pane, props.index, size, size, picture, "")
            : null}
          {field.id === 0 ? file_label(props.pane, props.index, text, "") : text}
        </span>
      );
    }
    if (metrics.length)
      details.push(
        <div
          style="position:absolute;width:0;height:0;overflow:hidden"
          aria-hidden="true"
        >
          {metrics}
        </div>
      );
  }
  const working = !!networkAction.value || !!discovery.value;
  return (
    <div
      id={"network-row-" + props.pane + "-" + props.index}
      className={
        props.grid
          ? "explorer-row" +
            mode +
            (marked ? " selected" : "") +
            (state?.focus === item.uri ? " focused" : "")
          : marked
            ? "explorer-storage-row marked"
            : "explorer-storage-row"
      }
      style={
        "height:" +
        props.height +
        "px;box-sizing:border-box;width:" +
        (props.grid && tab.viewMode === "icons"
          ? iconColumnWidth(props.pane) + "px;"
          : "100%;")
      }
      onContextMenu={(event) => {
        if (!mounted) return false;
        resetClick();
        activatePane(props.pane);
        if (!file_hit(props.pane, props.index, event.clientX, event.clientY, 1, 1))
          return false;
        if (!marked) markLocations(props.rows, "row", props.index);
        remoteMenu(props.pane, event.clientX, event.clientY, props.index);
        return true;
      }}
    >
      <button
        when={mounted && !props.grid}
        className="server-select"
        aria-pressed={marked}
        aria-label={"Select " + item.name}
        onClick={(event) => {
          activatePane(props.pane);
          markLocations(
            props.rows,
            "row",
            props.index,
            !event.shiftKey || event.ctrlKey,
            event.shiftKey
          );
        }}
      >
        {marked ? "✓" : "○"}
      </button>
      <div
        role="option"
        tabIndex={-1}
        id={"network-item-" + props.pane + "-" + props.index}
        className={
          props.grid
            ? "explorer-cell-name explorer-server-cell"
            : mounted
              ? "explorer-storage-name server-details"
              : "explorer-storage-name"
        }
        aria-label={label}
        aria-selected={marked}
        title={item.uri}
        pointerMiddle={true}
        onPointerEnter={(event) =>
          mounted &&
          !pressedUri &&
          scheduleHover(props.pane, props.index, event, () => {
            if (
              pressedUri ||
              networkAction.value ||
              discovery.value ||
              tab.remote?.selected[item.uri]
            )
              return false;
            const rows = networkRows(props.pane, tab, networkListing(tab.cwd));
            if (rows[props.index] !== item) return false;
            markLocations(rows, "row", props.index);
            return true;
          })
        }
        onPointerLeave={() => cancelHover(props.index)}
        onPointerDown={(event) => {
          cancelHover();
          resetPrefix();
          dragged = false;
          pressedUri = "";
          if (event.button === 1) {
            activatePane(props.pane);
            resetClick();
            if (mounted && item.link) {
              openServerItems([item], false, "", middleWindow.value ? "window" : "tab");
            } else if (mounted && item.browse) {
              if (middleWindow.value) openFolderWindow(item.uri);
              else openRemoteTab(item, paneTab(props.pane).cwd);
            }
            return true;
          }
          if (!mounted || event.button !== 0 || working) return false;
          if (
            event.pointerType !== "touch" &&
            !file_hit(props.pane, props.index, event.clientX, event.clientY, 1, 1)
          )
            return false;
          pressX = event.clientX;
          pressY = event.clientY;
          pressedUri = item.uri;
          return true;
        }}
        onPointerCancel={() => {
          pressedUri = "";
        }}
        onPointerMove={(event) => {
          if (pressedUri !== item.uri) return false;
          if (Math.abs(event.clientX - pressX) + Math.abs(event.clientY - pressY) >= 10)
            dragged = true;
          return dragged;
        }}
        onPointerUp={(event) => {
          if (
            !mounted &&
            event.button === 0 &&
            !working &&
            (item.browse || !deviceBusy.value)
          ) {
            activatePane(props.pane);
            openLocation(item);
            return true;
          }
          if (pressedUri !== item.uri) return false;
          pressedUri = "";
          if (!dragged) {
            activatePane(props.pane);
            const repeat = repeatedClick(
              paneTab(props.pane).id,
              props.pane,
              item.uri,
              event
            );
            if (!repeat)
              markLocations(
                props.rows,
                "row",
                props.index,
                event.ctrlKey,
                event.shiftKey
              );
            if (
              !event.ctrlKey &&
              !event.shiftKey &&
              !event.altKey &&
              repeat !== singleClick.value
            )
              openLocation(item);
            return true;
          }
          resetClick();
          const draggedItems = marked
            ? selectedLocations(paneTab(props.pane), props.rows)
            : [item];
          return routeDrop({
            paths: draggedItems.map((entry) => entry.uri),
            selection: draggedItems,
            serverFolders: !draggedItems.some(
              (entry) => !entry.browse || entry.file || entry.link
            ),
            x: event.clientX,
            y: event.clientY,
            action: event.shiftKey ? (event.ctrlKey ? "link" : "cut") : "copy"
          });
        }}
        aria-disabled={
          item.file
            ? !!networkAction.value || !!discovery.value
            : !item.browse && deviceBusy.value
        }
        onClick={(event) => {
          activatePane(props.pane);
          if (event.detail === 0) openLocation(item);
        }}
      >
        {props.grid
          ? file_art(
              props.pane,
              props.index,
              size,
              size,
              picture || <FileGlyph folder={!item.file && !item.link} />,
              ""
            )
          : null}
        {mounted && !props.grid
          ? details
          : file_label(
              props.pane,
              props.index,
              props.grid && tab.viewMode === "compact" ? compactName(label) : label,
              ""
            )}
      </div>
      <span when={!mounted && !split.value}>{item.browse ? "Browse" : "Connect"}</span>
      <button
        when={mounted && !props.grid}
        className="server-rename"
        disabled={working}
        onClick={() => {
          activatePane(props.pane);
          remoteName(item);
        }}
      >
        Rename…
      </button>
    </div>
  );
}

function resultLabel(pane: number, item: NetworkLocation): string {
  const tab = paneTab(pane);
  const results = tab.search?.remote;
  if (!results) return item.name;
  let name = item.name;
  let parent = results.parents[item.uri];
  while (parent && parent !== tab.cwd && results.names[parent]) {
    name = results.names[parent] + "/" + name;
    parent = results.parents[parent];
  }
  return name;
}

function networkIcon(item: NetworkLocation): string {
  if (item.browse) return "network-server";
  if (!item.file) return item.link ? "emblem-symbolic-link" : "folder";
  const type = entryType(serverEntry(item));
  if (type === "Image") return "image-x-generic";
  if (type === "Audio") return "audio-x-generic";
  if (type === "Video") return "video-x-generic";
  if (type === "Archive") return "package-x-generic";
  if (type === "PDF document") return "application-pdf";
  if (type === "Text document") return "text-x-generic";
  return "application-octet-stream";
}
