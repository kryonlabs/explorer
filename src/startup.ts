import { beginResident, sleeping, wake } from "./resident";
import { focus, print } from "ziran";
import { enterLocation, deviceBusy, setManagerActive } from "./devices";
import { localFilePath, serverAddress } from "./locations";
import { restoreSession } from "./session";
import { argv, env } from "ziran/process/command";
import { resolve } from "ziran/process/path";
import { filesystem } from "ziran/namespace/filesystem";
import {
  hiddenNames,
  isHidden,
  toLower,
  baseName,
  fileEntry,
  parentPath,
  lastOf,
  joinPath
} from "./model";
import type { Entry } from "./model";
import {
  desktopCapabilities,
  desktopRequest,
  pollFileManager
} from "ziran/desktop/desktop";
import { networkListing, networkRows, remoteCommand } from "./network";
import { serverEntry } from "./server-preview";
import { activePane, focusFiles, toggleSplit } from "./navigation";
import { preferencesOpen, startSplit, preferTabs } from "./preferences";
import { marksOpen } from "./marks";
import { imagePreview } from "./artwork";
import { bulkOpen, openBulkRenamer } from "./bulk";
import {
  active,
  networkRevision,
  mountedParents,
  selectRemote,
  busy,
  dialog,
  editingLocation,
  context,
  menuIndex,
  showProperties,
  revealPaths,
  virtualName,
  currentTab,
  entryPath,
  error,
  homeDirectory,
  newTab,
  navigateTracked,
  quitWindow,
  reload,
  resolvePath,
  selectTab,
  tabs,
  toggleHidden
} from "./store";

type Folder = {
  path: string;
  wanted: Record<string, boolean>;
  hidden: boolean;
  tab: string;
};
let pending: Folder[] = [];
type ServerRequest = {
  path: string;
  opened: string;
  names: string[];
  properties: boolean;
  bulk: boolean;
  tab: string;
};
const servers: ServerRequest[] = [];
let opening: ServerRequest | undefined;
function queueServer(
  uri: string,
  select: boolean,
  properties: boolean,
  bulk: boolean
): string {
  const end = uri.endsWith("/") ? uri.slice(0, -1) : uri;
  const slash = lastOf(end, "/");
  const child = select && slash >= end.indexOf("://") + 3;
  const path = child ? end.slice(0, slash + 1) : uri;
  const name = child ? decodeURIComponent(end.slice(slash + 1)) : "";
  if (name === "." || name === ".." || (bulk && !name))
    return "Choose a file or folder inside the server mount";
  let request = servers.find(
    (item) => item.path === path && item.properties === properties
  );
  if (!request) {
    request = { path, opened: "", names: [], properties, bulk, tab: "" };
    servers.push(request);
  }
  if (name && request.names.indexOf(name) < 0) request.names.push(name);
  return "";
}
function openServer(): void {
  const request = servers[0];
  servers.shift();
  request.tab = currentTab().id;
  enterLocation(request.path, "current", request);
  if (request.names.length || request.properties) {
    opening = request;
    networkRevision.value++;
  }
}
function finishServer(request: ServerRequest): boolean {
  const tab = currentTab();
  if (tab.id !== request.tab || tab.cwd !== request.opened || tab.searching) {
    opening = undefined;
    return false;
  }
  if (!tab.showHidden && request.names.some((name) => isHidden(name, true))) {
    toggleHidden();
    return true;
  }
  if (!mountedParents[tab.cwd]) {
    if (request.bulk && tab.directory?.loading) return false;
    opening = undefined;
    if (request.names.length) {
      const paths = request.names.map((name) => joinPath(tab.cwd, name));
      if (request.properties) openArguments(paths, "ShowItemProperties");
      else if (request.bulk) {
        // A mount with a namespace path already has a paged directory snapshot.
        // Use it once complete so the UI never waits for a stat per remote item.
        const directory = tab.directory;
        if (!directory || directory.error || directory.path !== tab.cwd) {
          error.value = directory?.error || "Cannot read the mounted folder";
          return true;
        }
        const found: Record<string, Entry> = {};
        const wanted: Record<string, boolean> = {};
        for (const path of paths) wanted[path] = true;
        for (const entry of directory.entries) {
          const path = joinPath(tab.cwd, entry.name);
          if (wanted[path]) found[path] = { ...fileEntry(entry), path };
        }
        const items: Entry[] = [];
        for (const path of paths) {
          if (!found[path]) {
            error.value = "Item no longer listed: " + path;
            return true;
          }
          items.push(found[path]);
        }
        openBulkRenamer(items);
      } else {
        const wanted: Record<string, boolean> = {};
        for (const path of paths) wanted[path] = true;
        pending.push({ path: tab.cwd, tab: tab.id, wanted, hidden: tab.showHidden });
      }
    } else if (request.properties) showProperties();
    return true;
  }
  const listing = networkListing(tab.cwd);
  if (!listing || listing.revision !== networkRevision.value) return false;
  opening = undefined;
  if (listing.message) {
    error.value = listing.message;
    return true;
  }
  const pane = activePane.value;
  const rows = networkRows(pane, tab, listing);
  const selected: Record<string, boolean> = {};
  const batch: Entry[] = [];
  const positions: Record<string, number> = {};
  for (let i = 0; i < request.names.length; i++) positions["/" + request.names[i]] = i;
  let first = -1,
    count = 0;
  for (let i = 0; i < rows.length; i++) {
    const item = rows[i];
    const uri = item.uri.endsWith("/") ? item.uri.slice(0, -1) : item.uri;
    let index = -1;
    try {
      index = positions["/" + decodeURIComponent(baseName(uri))];
    } catch {
      continue;
    }
    if (index === undefined) continue;
    if (request.bulk) {
      if (batch[index]) {
        error.value = "More than one server item matches a requested name";
        return true;
      }
      batch[index] = { ...serverEntry(item), path: item.uri };
    }
    if (first < 0) first = i;
    selected[item.uri] = true;
    count++;
  }
  if (request.bulk && count !== request.names.length) {
    error.value = "Bulk rename cancelled. Some requested server items are missing.";
    return true;
  }
  if (first >= 0) {
    const uri = rows[first].uri;
    selectRemote({ selected, focus: uri, anchor: uri }, count);
    focus("network-item-" + pane + "-" + first);
  }
  if (count !== request.names.length)
    error.value = "Some requested items are no longer in this folder";
  else if (request.properties) remoteCommand(pane, "properties");
  else if (request.bulk) openBulkRenamer(batch, true);
  return true;
}

export function openItemLocation(path: string): void {
  const folder = parentPath(path);
  navigateTracked(folder);
  if (error.value || currentTab().cwd !== folder) return;
  const info = filesystem({ action: "stat", path });
  const hidden = isHidden(
    baseName(path),
    info.ok && info.entry?.kind === "file",
    hiddenNames(folder)
  );
  if (hidden && !currentTab().showHidden) toggleHidden();
  pending.push({
    path: folder,
    wanted: { [path]: true },
    hidden,
    tab: currentTab().id
  });
  tickStartup();
  focusFiles();
}

// Build selections only after the listing has settled, including entries on later pages.
export function tickStartup(): boolean {
  if (opening && !deviceBusy.value && !dialog.value.kind) return finishServer(opening);
  if (!opening && servers.length && !deviceBusy.value && !dialog.value.kind) {
    newTab(homeDirectory);
    if (!error.value) openServer();
    else servers.shift();
    return true;
  }
  if (!pending.length) return false;
  const waiting: Folder[] = [];
  const list = tabs.value.map((item) => item);
  let changed = false;
  for (let j = 0; j < pending.length; j++) {
    const folder = pending[j];
    for (let i = 0; i < list.length; i++) {
      const tab = list[i];
      if (tab.id !== folder.tab || tab.cwd !== folder.path || tab.searching) continue;
      if (tab.directory && tab.directory.loading) {
        waiting.push(folder);
        break;
      }
      const selected: boolean[] = [];
      let focus = -1;
      for (let k = 0; k < tab.entries.length; k++) {
        const mark = folder.wanted[entryPath(tab, tab.entries[k])] === true;
        selected.push(mark);
        if (mark && focus < 0) focus = k;
      }
      if (focus >= 0) {
        list[i] = { ...tab, selected, focus, anchor: focus };
        changed = true;
      }
      break;
    }
  }
  pending = waiting;
  if (changed) {
    tabs.value = list;
    selectTab(active.value);
  }
  return changed;
}

let restored = false;
let forwarded = false;
export function startExplorer(): boolean {
  const args = argv();
  if (args.length === 2 && args[1] === "--daemon") {
    if (beginResident()) return true;
    print("Explorer --daemon requires desktop window control and a session bus");
    quitWindow();
    return false;
  }
  openArguments(args, "");
  if (forwarded) {
    quitWindow();
    return false;
  }
  if (startSplit.value && !restored) toggleSplit();
  return true;
}

let lastRequest = -100;
let listening: boolean | undefined;
let receiveTabs = false;
export function tickManager(time: number): boolean {
  if (time - lastRequest < 100) return false;
  lastRequest = time;
  if (listening === undefined) {
    const desktop = desktopCapabilities();
    listening = desktop.fileManager;
    receiveTabs = desktop.windowGroup;
  }
  if (
    pending.length ||
    opening ||
    servers.length ||
    deviceBusy.value ||
    busy.value ||
    dialog.value.kind ||
    editingLocation.value ||
    context.value ||
    menuIndex.value ||
    preferencesOpen.value ||
    bulkOpen.value ||
    marksOpen.value ||
    imagePreview.value
  )
    return false;
  if (revealPaths.value.length) {
    const paths = revealPaths.value;
    revealPaths.value = [];
    const failure = error.value;
    openArguments(paths, "ShowItems");
    if (failure) error.value = failure;
    focusFiles();
    return true;
  }
  if (receiveTabs) {
    const event = pollFileManager({ op: "pollTabs" });
    if (!event.ok) receiveTabs = false;
    else if (event.method) {
      openArguments(event.paths, event.method);
      focusFiles();
      return true;
    }
  }
  if (!listening) return false;
  const request = pollFileManager({ op: "pollFileManager" });
  setManagerActive(request.ok && request.active);
  if (!request.ok || !request.method) return false;
  openArguments(request.paths, request.method);
  if (!dialog.value.kind) focusFiles();
  return true;
}

// Relative CLI arguments use the launch directory only when the host can
// map it into the same namespace as the Explorer window.
function launchDirectory(): string {
  const root = env("ZX_NAMESPACE_ROOT");
  if (!root || root.charAt(0) !== "/") return homeDirectory;
  try {
    const cwd = resolve(".");
    const prefix = resolve(root);
    if (prefix === "/") return cwd;
    if (cwd === prefix) return "/";
    if (cwd.startsWith(prefix + "/")) return cwd.slice(prefix.length);
  } catch {
    return homeDirectory;
  }
  return homeDirectory;
}

function openArguments(args: string[], method: string): void {
  const external = method !== "";
  const resuming = external && sleeping();
  if (resuming) wake();
  const replace = resuming && tabs.value.length === 1;
  const first = external && !replace ? tabs.value.length : 0;
  const folders: Folder[] = [];
  const items: Entry[] = [];
  let select = method === "ShowItems" || method === "ShowItemProperties";
  let bulk = false;
  // Options can follow file arguments. Resolve the batch mode before collecting
  // any items, including directories and escaped server names.
  if (!external) {
    for (let i = 1; i < args.length && args[i] !== "--"; i++) {
      if (args[i] === "-B" || args[i] === "--bulk-rename") bulk = true;
    }
    if (bulk) select = true;
  }
  let reuse = preferTabs.value;
  let separate = external;
  const locations: string[] = [];
  let failure = "";
  let literal = external;
  for (let i = external ? 0 : 1; i < args.length; i++) {
    let word = args[i];
    if (toLower(word.slice(0, 5)) === "file:") {
      word = localFilePath(word);
      if (!word) {
        failure = "Invalid local file address";
        continue;
      }
    }
    if (!literal && word === "--") {
      literal = true;
      continue;
    }
    if (
      !literal &&
      (word === "--select" || word === "--bulk-rename" || word === "-B")
    ) {
      select = true;
      continue;
    }
    if (!literal && (word === "--help" || word === "--help-all" || word === "-h")) {
      print("Usage: explorer [OPTIONS] [--] [FILE OR FOLDER]...");
      print("  --daemon                 Wait for desktop requests without a window");
      print("  --select                 Select each item in its parent folder");
      print("  -B, --bulk-rename        Open the bulk renamer");
      print("  -w, --window, --new-window    Open a separate window");
      print("  --new-tab                Open tabs in a running window when available");
      print("  --location PATH          Start at PATH in a separate window");
      print(
        "  -q, --quit               Ask all Explorer windows in this namespace to close"
      );
      print("  -V, --version            Print version information");
      print("  -h, --help               Show these options");
      forwarded = true;
      return;
    }
    if (!literal && (word === "--version" || word === "-V")) {
      print("Kryon Explorer (development build, ZX API 1)");
      forwarded = true;
      return;
    }
    if (!literal && (word === "--quit" || word === "-q")) {
      desktopRequest({ op: "closeWindows" });
      forwarded = true;
      return;
    }
    if (!literal && word === "--new-tab") {
      reuse = true;
      continue;
    }
    if (
      !literal &&
      (word === "--location" ||
        word === "--new-window" ||
        word === "--window" ||
        word === "-w")
    ) {
      separate = true;
      continue;
    }
    if ((!external && word === "trash:///") || serverAddress(word)) {
      const issue = queueServer(
        word,
        select && word !== "trash:///",
        method === "ShowItemProperties",
        bulk
      );
      if (issue) failure = issue;
      continue;
    }
    if (virtualName(word)) {
      if (bulk) failure = "Choose files or folders to rename";
      separate = true;
      folders.push({ path: word, wanted: {}, hidden: false, tab: "" });
      continue;
    }
    if (!word) continue;
    if (!literal && word.charAt(0) === "-") {
      failure =
        "Unknown option " + word + ". Run explorer --help for available options.";
      continue;
    }
    const relative = word.charAt(0) !== "/" && word !== "~" && !word.startsWith("~/");
    if (relative && (external || word.indexOf("://") >= 0)) {
      failure = "Unsupported location";
      continue;
    }
    const path = resolvePath(relative ? launchDirectory() : homeDirectory, word);
    const result = filesystem({ action: "stat", path });
    if (!result.ok || !result.entry) {
      failure = path + ": " + (result.ok ? "Not found" : result.message);
      continue;
    }
    locations.push(path);
    const item = fileEntry(result.entry);
    if (bulk && path === "/") failure = "The filesystem root cannot be renamed";
    const reveal = path !== "/" && (select || item.kind !== "dir");
    const dir = reveal ? parentPath(path) : path;
    let folder: Folder | undefined;
    for (let k = 0; k < folders.length; k++)
      if (folders[k].path === dir) folder = folders[k];
    if (!folder) {
      folder = { path: dir, wanted: {}, hidden: false, tab: "" };
      folders.push(folder);
    }
    if (reveal && !folder.wanted[path]) {
      item.name = baseName(path);
      item.path = path;
      folder.wanted[path] = true;
      if (isHidden(item.name, item.kind === "file", hiddenNames(dir)))
        folder.hidden = true;
      items.push(item);
    }
  }
  if (bulk && servers.length) {
    if (folders.length || servers.length > 1)
      failure = "Choose items from one server folder per batch";
    if (failure) servers.length = 0;
  }
  if (
    reuse &&
    !separate &&
    !bulk &&
    !failure &&
    !servers.length &&
    desktopCapabilities().windowGroup
  ) {
    if (!locations.length) locations.push(homeDirectory);
    const result = desktopRequest({
      op: select ? "selectTabs" : "openTabs",
      paths: locations
    });
    if (result.ok) {
      forwarded = true;
      return;
    }
  }
  if (!external && args.length <= 1 && restoreSession()) {
    restored = true;
    return;
  }
  if (resuming && (!folders.length || method === "ShowItemProperties")) reload();
  if (method === "ShowItemProperties" && items.length) {
    showProperties(items);
    if (failure) error.value = failure;
    return;
  }
  if (!folders.length && !external) reload();
  for (let i = 0; i < folders.length; i++) {
    const folder = folders[i];
    if (i === 0 && (!external || replace)) {
      if (replace) navigateTracked(folder.path);
      else {
        tabs.value = [{ ...currentTab(), cwd: folder.path }];
        reload();
      }
    } else newTab(folder.path);
    if (error.value) {
      failure = error.value;
      continue;
    }
    if (folder.hidden && !currentTab().showHidden) toggleHidden();
    folder.tab = currentTab().id;
    pending.push(folder);
  }
  if (folders.length) selectTab(first);
  if (!external && !folders.length && servers.length) {
    openServer();
  } else tickStartup();
  if (failure) error.value = failure;
  else if (bulk && !opening) openBulkRenamer(items);
}
