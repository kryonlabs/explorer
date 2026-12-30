import { typeaheadHint } from "./typeahead";
import { placeIcon } from "./places";
import { imageDimensions } from "./artwork";
import { sidebarPicture } from "./sidebar-icon";
import { displayedWidth } from "./geometry";
import { activePane, middleWindow } from "./navigation";
import { mountedListingMessage, serverSpace } from "./network";
import { Network } from "./network-view";
import { refreshBadges, shortcutBadge } from "./marks";
import { Computer } from "./computer";
import {
  COMPUTER,
  NETWORK,
  isNetwork,
  mountedParents,
  virtualName,
  RECENT,
  isRecent,
  inspectFolder,
  sidebarFolderAction
} from "./store";
import {
  symbolicSidebar,
  placeSize,
  treeSize,
  alwaysTabs,
  fullTabPaths,
  middleClose,
  statusbarVisible
} from "./preferences";
import { bounds, signal, viewport } from "ziran";
import { filesystem } from "ziran/namespace/filesystem";
import type { Element } from "ziran";
import {
  active,
  statusFields,
  bookmarks,
  hiddenBookmarks,
  bookmarkLabel,
  currentTab,
  homeDirectory,
  moveBookmark,
  navigateTracked,
  newTab,
  openContextMenu,
  error,
  selectTab,
  moveTab,
  sidebarVisible,
  status,
  tabs,
  transferSelection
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
import { FileList } from "./file-list";
import { DirectoryTree } from "./tree";
import {
  activatePane,
  closeTabAt,
  moveTabToOtherPane,
  newWindow,
  paneActive,
  paneTabs,
  paneTab,
  split,
  treeVisible
} from "./navigation";
import { hasTrash } from "./capabilities";
import {
  busy,
  cancelOperation,
  paused,
  progress,
  togglePause,
  secondProgress,
  queued,
  showOperations,
  restoreSelected,
  showTrash,
  emptyTrash,
  isTrash,
  isTrashPath
} from "./store";

import { releasePlace } from "./toolbar-view.c";
export { ToolBar } from "./toolbar-view.c";
export {
  menuItems,
  runMenuShortcut,
  openMenu,
  aboutExplorer,
  MenuBar
} from "./menus.c";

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
