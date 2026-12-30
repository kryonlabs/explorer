import { focus, signal } from "ziran";
import type { KeyEvent } from "ziran";
import {
  closeDirectory,
  openDirectory,
  tickDirectory
} from "ziran/namespace/directory";
import type { Directory } from "ziran/namespace/directory";
import {
  currentTab,
  mountedParents,
  error,
  navigateTracked,
  visitMounted,
  editingLocation,
  openPath,
  locationText,
  resolvePath
} from "./store";
import { focusFiles } from "./navigation";
import { enterLocation } from "./devices";
import { networkListing, openLocation } from "./network";
import { localFilePath, serverAddress } from "./locations";
import { hiddenNames, isHidden, lastOf } from "./model";

export const suggestions = signal<string[]>([]);
export const highlighted = signal(-1);
let directory: Directory | undefined;
// Reuse a directory snapshot while editing its last path component.
let folder = "";
let includeHidden = false;
let names: string[] = [];
let prefix = "";
let fragment = "";
let fileAddress = false;
let pending = "";

function remote(text: string): boolean {
  const scheme = text.indexOf("://");
  return (
    text.slice(0, 5).toLowerCase() === "file:" ||
    (scheme > 0 && text.indexOf("/") > scheme)
  );
}
function relativeOnServer(text: string): boolean {
  return (
    !!mountedParents[currentTab().cwd] &&
    !!text &&
    !remote(text) &&
    !text.startsWith("/") &&
    text !== "~" &&
    !text.startsWith("~/")
  );
}
function serverPath(text: string): string {
  const cwd = currentTab().cwd;
  if (!mountedParents[cwd]) return "";
  if (remote(text)) return serverAddress(text) ? text : "";
  if (!relativeOnServer(text)) return "";
  let parent = cwd;
  let path = "";
  for (const part of text.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (path) path = path.slice(0, lastOf(path, "/"));
      else {
        parent = mountedParents[parent];
        if (!parent || !serverAddress(parent)) return "";
      }
    } else path += "/" + encodeURIComponent(part);
  }
  return (
    (parent.endsWith("/") ? parent.slice(0, -1) : parent) +
    path +
    (!path || text.endsWith("/") ? "/" : "")
  );
}
function serverParent(path: string): string {
  const parent = path.slice(0, lastOf(path, "/") + 1);
  if (mountedParents[parent]) return parent;
  const short = parent.slice(0, -1);
  return mountedParents[short] ? short : "";
}
// Completion only consults a snapshot. Typing an address must never connect to a server.
function serverSuggestions(text: string): void {
  const uri = serverPath(text);
  if (!uri) return;
  const parent = serverParent(uri);
  if (!parent) return;
  const listing = networkListing(parent);
  if (!listing || listing.message) return;
  const matches: string[] = [];
  const hidden = currentTab().showHidden || uri.charAt(lastOf(uri, "/") + 1) === ".";
  for (const item of listing.locations) {
    if (!item.uri.startsWith(uri) || (!hidden && isHidden(item.name, !!item.file)))
      continue;
    matches.push(item.uri);
  }
  suggestions.value = matches;
}
function openServerPath(text: string): void {
  const uri = serverPath(text);
  if (uri) {
    const parent = serverParent(uri.endsWith("/") ? uri.slice(0, -1) : uri);
    const listing = parent ? networkListing(parent) : undefined;
    if (listing && !listing.message) {
      for (const item of listing.locations) {
        if (item.uri === uri || (item.browse && item.uri === uri + "/")) {
          if (item.browse && !item.link && !item.file)
            visitMounted(item.uri, item.name, parent);
          else openLocation(item);
          return;
        }
      }
    }
    if (mountedParents[uri]) navigateTracked(uri);
    else enterLocation(uri);
  } else if (relativeOnServer(text))
    error.value = "This path is outside the mounted folder";
  else enterLocation(text);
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
    if (
      relativeOnServer(locationText.value) &&
      !shared.startsWith(locationText.value)
    ) {
      highlighted.value = 0;
      return;
    }
    // A common prefix can end inside a percent-encoded UTF-8 character.
    while (
      shared.length > locationText.value.length &&
      (fileAddress ? !localFilePath(shared) : remote(shared) && !serverAddress(shared))
    )
      shared = shared.slice(0, -1);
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
  const excluded = includeHidden ? undefined : hiddenNames(directory.path);
  for (let i = 0; i < directory.entries.length; i++) {
    const item = directory.entries[i];
    if (excluded && isHidden(item.name, item.kind === "file", excluded)) continue;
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
    const name = names[i];
    if (!name.startsWith(fragment)) continue;
    if (!fileAddress) list.push(prefix + name);
    else {
      const suffix = name.slice(fragment.length);
      const directory = suffix.endsWith("/");
      list.push(
        locationText.value +
          (directory
            ? encodeURIComponent(suffix.slice(0, -1)) + "/"
            : encodeURIComponent(suffix))
      );
    }
  }
  suggestions.value = list;
}
export function updateLocation(text: string): void {
  locationText.value = text;
  if (relativeOnServer(text) || (remote(text) && !localFilePath(text))) {
    clearLocation();
    fileAddress = false;
    if (mountedParents[currentTab().cwd]) serverSuggestions(text);
    return;
  }
  const local = remote(text) ? localFilePath(text) : text;
  if (!local) {
    clearLocation();
    return;
  }
  fileAddress = local !== text;
  const cut = lastOf(local, "/") + 1;
  prefix = local.slice(0, cut);
  fragment = local.slice(cut);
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
    if (relativeOnServer(text) || remote(text)) openServerPath(text);
    else openPath(resolvePath(currentTab().cwd, text));
  }
  focusFiles();
}
export function locationKey(event: KeyEvent): boolean {
  if (event.ctrlKey || event.altKey) return false;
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
  if (relativeOnServer(text) || (remote(text) && !localFilePath(text))) {
    if (!suggestions.value.length) updateLocation(text);
    if (!suggestions.value.length) return false;
    browse(key === "Tab" && event.shiftKey ? "ArrowUp" : key);
    return true;
  }
  if (
    key === "Tab" &&
    !remote(text) &&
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
