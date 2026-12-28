import { signal } from "ziran";
import { desktopCapabilities, desktopNetwork } from "ziran/desktop/desktop";
import { readFiles } from "ziran/clipboard/clipboard";
import type { NetworkRequest, NetworkLocation } from "ziran/desktop/desktop";
import {
  currentTab,
  openPrompt,
  makeDialog,
  dialog,
  promptValue,
  openDialog,
  closeDialog,
  paste,
  visitMounted,
  mountedParents,
  userFolder,
  error,
  status,
  isNetwork,
  networkRevision,
  navigateTracked,
  networkNames
} from "./store";
import { sortedEntries, foldersFirst, caseSensitive } from "./model";
import type { Entry } from "./model";
import type { Tab } from "./store";
import { enterLocation } from "./devices";

export const networkAction = signal("");
export const discovery = signal("");
type Listing = { locations: NetworkLocation[]; message: string };
const cache = signal<Record<string, Listing>>({});
const recentFolders: string[] = [];
function remember(uri: string, listing: Listing): void {
  const next: Record<string, Listing> = { [uri]: listing };
  const index = recentFolders.indexOf(uri);
  if (index >= 0) recentFolders.splice(index, 1);
  if (recentFolders.length >= 8) recentFolders.shift();
  for (const key of recentFolders) next[key] = cache.value[key];
  recentFolders.push(uri);
  cache.value = next;
}
const sorted: { source: Listing; key: string; rows: NetworkLocation[] }[] = [];
export function networkRows(
  pane: number,
  tab: Tab,
  listing?: Listing
): NetworkLocation[] {
  if (!listing) return [];
  if (!mountedParents[tab.cwd]) return listing.locations;
  const key =
    tab.sortMode +
    ":" +
    tab.sortReverse +
    ":" +
    tab.showHidden +
    ":" +
    foldersFirst.value +
    ":" +
    caseSensitive.value;
  const last = sorted[pane];
  if (last && last.source === listing && last.key === key) return last.rows;
  const entries: Entry[] = [];
  for (let i = 0; i < listing.locations.length; i++) {
    const item = listing.locations[i];
    if (!tab.showHidden && item.name.charAt(0) === ".") continue;
    entries.push({
      name: item.name,
      kind: item.file ? "file" : "dir",
      size: item.size || 0,
      id: "" + i
    });
  }
  const rows = sortedEntries(entries, tab.sortMode, tab.sortReverse).map(
    (entry) => listing.locations[Number(entry.id)]
  );
  sorted[pane] = { source: listing, key, rows };
  return rows;
}
let visited = "";
let revision = -1;
let cancelling = false;
export function networkListing(uri: string): Listing | undefined {
  return cache.value[uri];
}
let uploads: string[] = [];
let uploadFolder = "";
function beginRemote(request: NetworkRequest, success: string): boolean {
  if (discovery.value || networkAction.value) {
    error.value = "Finish the current network operation first";
    return false;
  }
  const result = desktopNetwork(request);
  if (!result.ok) {
    error.value = result.message;
    return false;
  }
  error.value = "";
  networkAction.value = success;
  return true;
}
export function newFolderHere(): void {
  if (mountedParents[currentTab().cwd]) remoteName();
  else openPrompt("folder", "New Folder");
}
export function remoteName(item?: NetworkLocation): void {
  const next = makeDialog("remoteName");
  next.title = item ? "Rename" : "New folder";
  next.text = item ? item.uri : currentTab().cwd;
  next.index = item ? 1 : 0;
  promptValue.value = item ? item.name : "New Folder";
  openDialog(next);
}
export function submitRemoteName(): boolean {
  const current = dialog.value;
  if (current.kind !== "remoteName") return false;
  const name = promptValue.value;
  if (
    beginRemote(
      {
        op: current.index ? "renameRemote" : "createRemoteFolder",
        uri: current.text,
        name
      },
      (current.index ? "Renamed to " : "Created ") + name
    )
  )
    closeDialog();
  else dialog.value = { ...current, note: error.value };
  return true;
}
function nextUpload(): void {
  const source = uploads[0];
  uploads = uploads.slice(1);
  if (!beginRemote({ op: "upload", uri: uploadFolder, source }, "Uploaded " + source))
    uploads = [];
}
export function pasteHere(): void {
  const uri = currentTab().cwd;
  if (!mountedParents[uri]) {
    paste();
    return;
  }
  if (networkAction.value || discovery.value) {
    error.value = "Finish the current network operation first";
    return;
  }
  const data = readFiles();
  if (!data.ok) {
    error.value = data.message;
    return;
  }
  if (data.action === "cut" || !data.paths.length) {
    error.value = "Copy local files to upload them";
    return;
  }
  uploads = data.paths;
  uploadFolder = uri;
  nextUpload();
}
export function openLocation(item: NetworkLocation): void {
  if (item.file) {
    if (discovery.value || networkAction.value) return;
    const directory = userFolder("DOWNLOAD", "Downloads");
    if (!directory) {
      error.value = "Enable the Downloads folder in desktop settings";
      return;
    }
    beginRemote(
      { op: "download", uri: item.uri, directory },
      "Saved " + item.name + " to Downloads"
    );
  } else if (item.browse && mountedParents[currentTab().cwd]) {
    visitMounted(item.uri, item.name, currentTab().cwd);
  } else if (item.browse) {
    networkNames[item.uri] = item.name;
    navigateTracked(item.uri);
  } else enterLocation(item.uri);
}
export function stopDiscovery(): void {
  if (networkAction.value) {
    desktopNetwork({ op: "cancelNetwork" });
    networkAction.value = "";
    uploads = [];
    networkRevision.value++;
    return;
  }
  if (!discovery.value || cancelling) return;
  const reply = desktopNetwork({ op: "cancelNetwork" });
  cancelling = reply.ok && reply.pending;
  if (!cancelling) discovery.value = "";
}
export function tickNetwork(): boolean {
  if (networkAction.value) {
    const state = desktopNetwork({ op: "pollNetwork" });
    if (state.ok && state.pending) return false;
    if (state.ok) status.value = networkAction.value;
    else {
      error.value = state.message;
      uploads = [];
    }
    networkAction.value = "";
    networkRevision.value++;
    if (uploads.length) nextUpload();
    return true;
  }
  const path = currentTab().cwd;
  const uri = isNetwork(path) ? path : "";
  if (discovery.value && discovery.value !== uri) stopDiscovery();
  if (cancelling) {
    const state = desktopNetwork({ op: "pollNetwork" });
    if (state.ok && state.pending) return false;
    cancelling = false;
    discovery.value = "";
  }
  if (!uri) {
    visited = "";
    return false;
  }
  const fresh = visited !== uri || revision !== networkRevision.value;
  if (!fresh && !discovery.value) return false;
  if (!desktopCapabilities().network) return false;
  if (fresh && discovery.value) {
    stopDiscovery();
    return true;
  }
  visited = uri;
  revision = networkRevision.value;
  const result = fresh
    ? desktopNetwork({
        op: mountedParents[uri] ? "browseMounted" : "browseNetwork",
        uri
      })
    : desktopNetwork({ op: "pollNetwork" });
  if (result.ok && result.pending) {
    discovery.value = uri;
    return fresh;
  }
  discovery.value = "";
  const last = networkListing(uri);
  const listing: Listing = result.ok
    ? { locations: result.locations, message: "" }
    : { locations: last ? last.locations : [], message: result.message };
  remember(uri, listing);
  return true;
}
