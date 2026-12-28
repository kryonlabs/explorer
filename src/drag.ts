import { offerDrop } from "./extensions";
import { bounds } from "ziran";
import type { PointerEvent } from "ziran";
import { fileCapabilities, readDrop, startDrag } from "ziran/clipboard/clipboard";
import { activatePane, paneTab, split } from "./navigation";
import { clickRow, currentTab, entryPath, error, pastePaths } from "./store";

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

export function tickDrops(): boolean {
  if (!initialized) {
    const capabilities = fileCapabilities();
    dragAvailable = capabilities.drag;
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
  for (let pane = 0; pane < (split.value ? 2 : 1); pane++) {
    if (!inside("explorer-files-" + pane, drop.x, drop.y)) {
      continue;
    }
    const tab = paneTab(pane);
    let destination = tab.cwd;
    for (let i = 0; i < tab.entries.length; i++) {
      if (
        tab.entries[i].kind === "dir" &&
        inside("explorer-entry-" + pane + "-" + i, drop.x, drop.y)
      ) {
        destination = entryPath(tab, tab.entries[i]);
        break;
      }
    }
    activatePane(pane);
    if (!offerDrop(drop.paths, destination, drop.action === "cut"))
      pastePaths(drop.paths, drop.action === "cut", destination);
    return true;
  }
  error.value = "Drop files onto a folder or a file pane";
  return true;
}
