import { print } from "ziran";
import { enterLocation, deviceBusy, setManagerActive } from "./devices";
import { localFilePath, serverAddress } from "./locations";
import { restoreSession } from "./session";
import { argv, env } from "ziran/process/command";
import { resolve } from "ziran/process/path";
import { filesystem } from "ziran/namespace/filesystem";
import { toLower, baseName, fileEntry, parentPath } from "./model";
import type { Entry } from "./model";
import {
  desktopCapabilities,
  desktopRequest,
  pollFileManager
} from "ziran/desktop/desktop";
import { focusFiles, toggleSplit } from "./navigation";
import { preferencesOpen, startSplit, preferTabs } from "./preferences";
import { marksOpen } from "./marks";
import { imagePreview } from "./artwork";
import { bulkOpen, openBulkRenamer } from "./bulk";
import {
  active,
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
const servers: string[] = [];

export function openItemLocation(path: string): void {
  const folder = parentPath(path);
  navigateTracked(folder);
  if (error.value || currentTab().cwd !== folder) return;
  const hidden = baseName(path).charAt(0) === ".";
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
  if (servers.length && !deviceBusy.value) {
    const path = servers[0];
    servers.shift();
    newTab(homeDirectory);
    if (!error.value) enterLocation(path);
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
  const first = external ? tabs.value.length : 0;
  const folders: Folder[] = [];
  const items: Entry[] = [];
  let select = method === "ShowItems" || method === "ShowItemProperties";
  let bulk = false;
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
      if (word !== "--select") bulk = true;
      continue;
    }
    if (!literal && (word === "--help" || word === "--help-all" || word === "-h")) {
      print("Usage: explorer [OPTIONS] [--] [FILE OR FOLDER]...");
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
    if (!external && (word === "trash:///" || serverAddress(word))) {
      servers.push(word);
      continue;
    }
    if (virtualName(word)) {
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
      if (item.name.charAt(0) === ".") folder.hidden = true;
      items.push(item);
    }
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
  if (method === "ShowItemProperties" && items.length) {
    showProperties(items);
    if (failure) error.value = failure;
    return;
  }
  if (!folders.length && !external) reload();
  for (let i = 0; i < folders.length; i++) {
    const folder = folders[i];
    if (i === 0 && !external) {
      tabs.value = [{ ...currentTab(), cwd: folder.path }];
      reload();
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
    const path = servers[0];
    servers.shift();
    enterLocation(path);
  } else tickStartup();
  if (failure) error.value = failure;
  else if (bulk) openBulkRenamer(items);
}
