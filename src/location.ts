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
import { completionRequest, serverMatches, matchNames, browseMatches } from "./completion.c";
type CompletionRequest = ReturnType<typeof completionRequest>;
import { hiddenNames, isHidden } from "./model";

export const suggestions = signal<string[]>([]);
export const highlighted = signal(-1);
let directory: Directory | undefined;
// Reuse a directory snapshot while editing its last path component.
let folder = "";
let includeHidden = false;
let names: string[] = [];
let pending = "";
function request(text: string): CompletionRequest {
  const tab = currentTab();
  return completionRequest(text, tab.cwd, mountedParents, tab.showHidden);
}
function openServerPath(text: string, query: CompletionRequest): void {
  const uri = query.uri;
  if (uri) {
    const parent = query.openParent;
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
  } else if (query.relative)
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
  const text = locationText.value;
  const result = browseMatches(key, suggestions.value, highlighted.value, text, request(text));
  if (result.index !== undefined) highlighted.value = result.index;
  if (result.text !== undefined) replaceText(result.text);
  if (result.clear) clearLocation();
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
  const text = locationText.value;
  suggestions.value = matchNames(names, request(text), text);
}
export function updateLocation(text: string): void {
  locationText.value = text;
  const query = request(text);
  if (query.network || !text) {
    clearLocation();
    // Typing only consults cached listings and never starts a connection.
    const listing = query.parent ? networkListing(query.parent) : undefined;
    if (listing && !listing.message)
      suggestions.value = serverMatches(query, listing.locations);
    return;
  }
  const path = resolvePath(currentTab().cwd, query.prefix);
  const hidden = query.hidden;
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
    const query = request(text);
    if (query.relative || query.remote) openServerPath(text, query);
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
  const query = request(text);
  if (query.network) {
    if (!suggestions.value.length) updateLocation(text);
    if (!suggestions.value.length) return false;
    browse(key === "Tab" && event.shiftKey ? "ArrowUp" : key);
    return true;
  }
  if (
    key === "Tab" &&
    !query.remote &&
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
