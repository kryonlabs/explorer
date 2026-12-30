import { file_hit } from "./file-view.c";
import type { NetworkLocation } from "ziran/desktop/desktop";
import { bulkOpen, addBatchPaths } from "./bulk";
import { preferencesOpen } from "./preferences";
import { marksOpen } from "./marks";
import { imagePreview } from "./artwork";
import {
  uploadFiles,
  networkRows,
  networkListing,
  pasteLocations,
  makeServerLinks
} from "./network";
import { filesystem } from "ziran/namespace/filesystem";
import { joinPath } from "./model";
import { serverAddress } from "./locations";
import { branches } from "./tree";
import { offerDrop } from "./extensions";
import { bounds } from "ziran";
import type { PointerEvent } from "ziran";
import {
  acceptSaves,
  fileCapabilities,
  readDrop,
  saveDrop,
  startDrag
} from "ziran/clipboard/clipboard";
import { PLACES } from "./places";
import { devices, volumes } from "./devices";
import { activatePane, paneTab, paneTabs, split } from "./navigation";
import {
  addFolderBookmarks,
  bookmarks,
  breadcrumbPaths,
  dialog,
  editingLocation,
  locationBar,
  confirmTrashDrop,
  mountedParents,
  isTrashPath,
  sidebarVisible,
  clickRow,
  currentTab,
  entryPath,
  error,
  pastePaths
} from "./store";

let initialized = false;
let dragAvailable = false;
let pointerX = 0;
let pointerY = 0;
let pressed = false;
let sourcePane = 0;
let sourceIndex = 0;

export function beginDrag(pane: number, index: number, event: PointerEvent): void {
  if (event.button !== 0) {
    return;
  }
  pointerX = event.clientX;
  pointerY = event.clientY;
  sourcePane = pane;
  sourceIndex = index;
  pressed = true;
}

export function endDrag(): boolean {
  const clicked = pressed;
  pressed = false;
  return clicked;
}

export function moveDrag(event: PointerEvent): boolean {
  if (
    !pressed ||
    !dragAvailable ||
    Math.abs(event.clientX - pointerX) + Math.abs(event.clientY - pointerY) < 10
  ) {
    return false;
  }
  pressed = false;
  activatePane(sourcePane);
  if (!currentTab().selected[sourceIndex]) {
    clickRow(sourceIndex, false, false);
  }
  const paths: string[] = [];
  const tab = currentTab();
  for (let i = 0; i < tab.entries.length; i++) {
    if (tab.selected[i]) {
      paths.push(entryPath(tab, tab.entries[i]));
    }
  }
  const result = startDrag(paths);
  if (!result.ok) {
    error.value = result.message;
  }
  return true;
}

function inside(id: string, x: number, y: number): boolean {
  const box = bounds(id);
  return (
    box !== undefined &&
    x >= box.x &&
    x < box.x + box.width &&
    y >= box.y &&
    y < box.y + box.height
  );
}

function sidebarTarget(x: number, y: number): string {
  if (!sidebarVisible.value || !inside("explorer-sidebar", x, y)) return "";
  for (let i = 0; i < branches.value.length; i++) {
    const path = branches.value[i].path;
    if (inside("explorer-tree-" + path, x, y)) return path;
  }
  if (inside("explorer-trash", x, y)) return "trash:///";
  if (inside("explorer-root", x, y)) return "/";
  for (let i = 0; i < PLACES.length; i++)
    if (inside("explorer-place-" + i, x, y)) return PLACES[i].path;
  for (let i = 0; i < bookmarks.value.length; i++)
    if (inside("explorer-bookmark-" + i, x, y)) return bookmarks.value[i];
  for (let i = 0; i < devices.value.length; i++)
    if (inside("explorer-device-" + i, x, y))
      return devices.value[i].path || devices.value[i].uri || "";
  for (let i = 0; i < volumes.value.length; i++)
    if (inside("explorer-volume-" + i, x, y)) return volumes.value[i].path;
  return "";
}

type Drop = {
  save?: string;
  selection?: NetworkLocation[];
  x: number;
  y: number;
  paths: string[];
  serverFolders?: boolean;
  action: "copy" | "cut" | "link";
};

let saveAnswered = false;
function deliver(
  drop: Drop,
  destination: string,
  server = !!mountedParents[destination]
): boolean {
  const { paths, action } = drop;
  if (drop.save) {
    // The other application writes the file itself, so it needs a local folder.
    const local = !server && destination.startsWith("/") && !isTrashPath(destination);
    const reply = saveDrop(local ? joinPath(destination, drop.save) : null);
    saveAnswered = true;
    if (!local) error.value = "Drop this file onto a local folder";
    else if (!reply.ok) error.value = drop.save + ": " + reply.message;
    return true;
  }
  if (paths.length && paths[0].charAt(0) !== "/") {
    if (action === "link" && server && drop.selection)
      makeServerLinks(drop.selection, destination);
    else if (action === "link") error.value = "Create links on the same mounted server";
    else pasteLocations(paths, destination, action === "cut", server, drop.selection);
    return true;
  }
  if (destination === "trash:///" || isTrashPath(destination)) {
    if (action === "link") error.value = "Cannot create a link in Trash";
    else confirmTrashDrop(paths);
  } else if (server) {
    if (action !== "link") uploadFiles(destination, paths, action === "cut");
    else error.value = "Cannot create a local link on a server";
  } else if (destination.charAt(0) !== "/") {
    error.value = "Drop files onto a writable folder";
  } else if (action === "link") pastePaths(paths, false, destination, true);
  else if (!offerDrop(paths, destination, action === "cut"))
    pastePaths(paths, action === "cut", destination);
  return true;
}

export function tickDrops(): boolean {
  if (!initialized) {
    const capabilities = fileCapabilities();
    dragAvailable = capabilities.drag;
    if (capabilities.drop) acceptSaves();
    initialized = true;
  }
  const drop = readDrop();
  if (!drop.ok) {
    if (drop.error !== "empty" && drop.error !== "unsupported") {
      error.value = drop.message;
      return true;
    }
    return false;
  }
  // A drop over a modal must never transfer files into the obscured pane.
  if (
    dialog.value.kind ||
    preferencesOpen.value ||
    marksOpen.value ||
    imagePreview.value ||
    (drop.save && bulkOpen.value)
  ) {
    if (drop.save) saveDrop(null);
    return false;
  }
  if (bulkOpen.value) {
    addBatchPaths(drop.paths);
    return true;
  }
  saveAnswered = false;
  const changed = routeDrop(drop);
  if (drop.save && !saveAnswered) saveDrop(null);
  return changed;
}
export function routeDrop(drop: Drop): boolean {
  if (
    !drop.save &&
    sidebarVisible.value &&
    inside("explorer-sidebar", drop.x, drop.y) &&
    (inside("explorer-places-heading", drop.x, drop.y) ||
      inside("explorer-bookmarks-heading", drop.x, drop.y))
  ) {
    for (const path of drop.paths) {
      if (drop.serverFolders && serverAddress(path)) continue;
      if (path.charAt(0) !== "/" || isTrashPath(path)) {
        error.value = "Drop folders here to add bookmarks";
        return true;
      }
      const info = filesystem({ action: "stat", path });
      if (!info.ok || info.entry?.kind !== "directory") {
        error.value = info.ok ? "Only folders can be bookmarked" : info.message;
        return true;
      }
    }
    addFolderBookmarks(drop.paths);
    return true;
  }
  const sidebar = sidebarTarget(drop.x, drop.y);
  if (sidebar) return deliver(drop, sidebar, serverAddress(sidebar));
  if (
    locationBar.value === "buttons" &&
    !editingLocation.value &&
    inside("explorer-crumbs", drop.x, drop.y)
  ) {
    const paths = breadcrumbPaths(currentTab().cwd);
    for (let i = 0; i < paths.length; i++)
      if (inside("explorer-crumb-" + i, drop.x, drop.y)) return deliver(drop, paths[i]);
  }
  for (let pane = 0; pane < (split.value ? 2 : 1); pane++) {
    const list = paneTabs(pane);
    for (let i = 0; i < list.length; i++) {
      if (inside("explorer-tab-" + list[i].id, drop.x, drop.y))
        return deliver(drop, list[i].cwd);
    }
    if (!inside("explorer-files-" + pane, drop.x, drop.y)) {
      continue;
    }
    const tab = paneTab(pane);
    if (isTrashPath(tab.cwd)) return deliver(drop, tab.cwd);
    if (mountedParents[tab.cwd]) {
      const rows = networkRows(
        pane,
        tab,
        tab.search?.remote || networkListing(tab.cwd)
      );
      activatePane(pane);
      for (let index = 0; index < rows.length; index++) {
        const folder = rows[index];
        if (
          folder.browse &&
          !folder.file &&
          inside("network-row-" + pane + "-" + index, drop.x, drop.y) &&
          file_hit(pane, index, drop.x, drop.y, 1, 1)
        )
          return deliver(drop, folder.uri, true);
      }
      return deliver(drop, tab.cwd);
    }
    let destination = tab.cwd;
    for (let i = 0; i < tab.entries.length; i++) {
      if (
        tab.entries[i].kind === "dir" &&
        inside("explorer-entry-" + pane + "-" + i, drop.x, drop.y) &&
        file_hit(pane, i, drop.x, drop.y, 1, 1)
      ) {
        destination = entryPath(tab, tab.entries[i]);
        break;
      }
    }
    activatePane(pane);
    return deliver(drop, destination);
  }
  error.value = "Drop files onto a folder or a file pane";
  return true;
}
