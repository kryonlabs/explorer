import { focus, signal } from "ziran";
import type { KeyEvent } from "ziran";
import {
  closeDirectory,
  openDirectory,
  tickDirectory
} from "ziran/namespace/directory";
import type { Directory } from "ziran/namespace/directory";
import { filesystem } from "ziran/namespace/filesystem";
import { desktopRequest } from "ziran/desktop/desktop";
import { currentTab, editingLocation, error, locationText, resolvePath } from "./store";
import { focusFiles } from "./navigation";
import { enterLocation } from "./devices";
import { lastOf } from "./model";

export const suggestions = signal<string[]>([]);
export const highlighted = signal(-1);
let directory: Directory | undefined;
// Reuse a directory snapshot while editing its last path component.
let folder = "";
let includeHidden = false;
let names: string[] = [];
let prefix = "";
let fragment = "";
let pending = "";

function remote(text: string): boolean {
  const scheme = text.indexOf("://");
  return scheme > 0 && text.indexOf("/") > scheme;
}
export function clearLocation(): void {
  if (directory) closeDirectory(directory);
  directory = undefined;
  folder = "";
  names = [];
  pending = "";
  highlighted.value = -1;
  suggestions.value = [];
}
function replaceText(text: string): void {
  locationText.value = text;
  focus("explorer-address", text.length);
}
function browse(key: string): void {
  const list = suggestions.value;
  if (!list.length) return;
  const index = highlighted.value;
  if (key === "ArrowUp") highlighted.value = index <= 0 ? list.length - 1 : index - 1;
  else if (key === "ArrowDown") highlighted.value = (index + 1) % list.length;
  else if (index >= 0 || list.length === 1) {
    replaceText(list[index < 0 ? 0 : index]);
    clearLocation();
  } else {
    let shared = list[0];
    for (let i = 1; i < list.length; i++) {
      let n = 0;
      while (n < shared.length && shared.charAt(n) === list[i].charAt(n)) n++;
      shared = shared.slice(0, n);
    }
    if (shared.length > locationText.value.length) replaceText(shared);
    else highlighted.value = 0;
  }
}
export function tickLocation(time: number): boolean {
  if (!directory) return false;
  if (!editingLocation.value) {
    clearLocation();
    return true;
  }
  if (directory.loading) tickDirectory(directory, time);
  if (directory.loading) return false;
  for (let i = 0; i < directory.entries.length; i++) {
    const item = directory.entries[i];
    names.push(item.name + (item.kind === "directory" ? "/" : ""));
  }
  closeDirectory(directory);
  directory = undefined;
  filterNames();
  if (pending) browse(pending);
  pending = "";
  return true;
}
function filterNames(): void {
  const list: string[] = [];
  for (let i = 0; i < names.length; i++) {
    if (names[i].indexOf(fragment) === 0) list.push(prefix + names[i]);
  }
  suggestions.value = list;
}
export function updateLocation(text: string): void {
  locationText.value = text;
  if (!text || remote(text)) {
    clearLocation();
    return;
  }
  const cut = lastOf(text, "/") + 1;
  prefix = text.slice(0, cut);
  fragment = text.slice(cut);
  const tab = currentTab();
  const path = resolvePath(tab.cwd, prefix);
  const hidden = tab.showHidden || fragment.charAt(0) === ".";
  if (folder === path && includeHidden === hidden) {
    highlighted.value = -1;
    pending = "";
    if (!directory) filterNames();
    return;
  }
  clearLocation();
  folder = path;
  includeHidden = hidden;
  directory = openDirectory(path, { sort: "name", hidden, watch: false });
}
export function acceptLocation(text: string): void {
  clearLocation();
  editingLocation.value = false;
  if (text) {
    if (remote(text)) enterLocation(text);
    else {
      const path = resolvePath(currentTab().cwd, text);
      const info = filesystem({ action: "stat", path });
      if (info.ok && info.entry && info.entry.kind === "file") {
        const result = desktopRequest({ op: "open", path });
        error.value = result.ok ? "" : result.message;
      } else enterLocation(path);
    }
  }
  focusFiles();
}
export function locationKey(event: KeyEvent): boolean {
  const key = event.key;
  const text = locationText.value;
  if (key === "Escape" || key === "Enter") {
    acceptLocation(
      key === "Escape"
        ? ""
        : highlighted.value >= 0
          ? suggestions.value[highlighted.value]
          : text
    );
    return true;
  }
  if (key !== "Tab" && key !== "ArrowDown" && key !== "ArrowUp") return false;
  if (remote(text)) return false;
  if (
    key === "Tab" &&
    (text === "~" ||
      text === "." ||
      text === ".." ||
      text === "" ||
      text.slice(-2) === "/." ||
      text.slice(-3) === "/..")
  ) {
    const path = resolvePath(currentTab().cwd, text);
    clearLocation();
    replaceText(path === "/" ? path : path + "/");
    return true;
  }
  if (!directory && !suggestions.value.length) updateLocation(text);
  const direction = key === "Tab" && event.shiftKey ? "ArrowUp" : key;
  if (directory) pending = direction;
  else browse(direction);
  return true;
}
