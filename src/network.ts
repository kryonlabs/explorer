import { planRenames } from "./rename-plan";
import { renameSelection } from "./rename";
import { directCopy } from "./copy-policy";
import {
  serverEntry,
  serverDimensions,
  cancelPreview,
  previewPending,
  tickPreview,
  tickServerItems
} from "./server-preview";
import { filesystem } from "ziran/namespace/filesystem";
import { focus, signal } from "ziran";
import {
  chooseHandler,
  desktopCapabilities,
  desktopNetwork
} from "ziran/desktop/desktop";
import { readLocations, writeLocations } from "ziran/clipboard/clipboard";
import type {
  NetworkRequest,
  NetworkLocation,
  NetworkChange,
  DesktopError,
  NetworkState
} from "ziran/desktop/desktop";
import {
  currentTab,
  openContextMenu,
  openInfo,
  showSelectionProperties,
  editPropertyName,
  editPermissions,
  permissionChanges,
  addApplicationDetails,
  runSearch,
  addFolderBookmarks,
  openFolderBatch,
  openFolderTab,
  isTrashPath,
  entryPath,
  targets,
  selectRemote,
  listingTotals,
  countItem,
  describeItems,
  statusFields,
  openPrompt,
  makeDialog,
  dialog,
  promptValue,
  openDialog,
  closeDialog,
  pastePaths,
  visitMounted,
  mountedParents,
  userFolder,
  error,
  status,
  isNetwork,
  networkRevision,
  localFilesChanged,
  duplicateName,
  recordOperation,
  serverHistoryPending,
  recordServerHistory,
  verifyServerCopies,
  validName,
  navigateTracked,
  networkNames
} from "./store";
import {
  baseName,
  parentPath,
  formatSize,
  addAllocation,
  appendSizes,
  permissions,
  searchMatches,
  matchSelectionPattern,
  sortedEntries,
  modifiedLabel,
  foldersFirst,
  caseSensitive
} from "./model";
import { isHidden } from "./model";
import type { Entry } from "./model";
import type { Tab, RemoteResults, Dialog, ListingTotals } from "./store";
import { enterLocation } from "./devices";

const serverBytes = signal(0);
export const serverPaused = signal(false);
let pauseChanged = false;
let betweenItems = false;
export function canPauseServer(): boolean {
  if (stoppingMove || !networkAction.value || !transfers.length) return false;
  const request = transfers[position - 1].request;
  const op = request.op;
  return (
    op === "download" ||
    op === "upload" ||
    op === "copyRemote" ||
    (request.op === "moveRemote" && !!request.merge) ||
    op === "moveToLocal" ||
    op === "moveToServer"
  );
}
export function toggleServerPause(): void {
  if (!canPauseServer()) return;
  serverPaused.value = !serverPaused.value;
  pauseChanged = true;
}
function resetPause(): void {
  serverPaused.value = false;
  pauseChanged = false;
  betweenItems = false;
}
export const networkAction = signal("");
export const discovery = signal("");
export type ServerSpace = { size: number; free: number };
type Listing = {
  locations: NetworkLocation[];
  message: string;
  revision?: number;
  space?: ServerSpace;
};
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
  listing = tab.search?.remote || listing;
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
    caseSensitive.value +
    ":" +
    listing.locations.length;
  const last = sorted[pane];
  if (last && last.source === listing && last.key === key) return last.rows;
  const entries: Entry[] = [];
  for (let i = 0; i < listing.locations.length; i++) {
    const item = listing.locations[i];
    if (!tab.showHidden && isHidden(item.name, !!item.file)) continue;
    entries.push({
      ...serverEntry(item),
      path: item.uri.endsWith("/") ? item.uri.slice(0, -1) : item.uri,
      id: "" + i
    });
  }
  const rows = sortedEntries(entries, tab.sortMode, tab.sortReverse).map(
    (entry) => listing.locations[Number(entry.id)]
  );
  sorted[pane] = { source: listing, key, rows };
  return rows;
}
let reveal: { tab: string; parent: string; uri: string; pane: number } | undefined;
let visited = "";
let revision = -1;
let cancelling = false;
const pageSize = 512;
let pages: NetworkLocation[] = [];
export function networkListing(uri: string): Listing | undefined {
  return cache.value[uri];
}
// Total and free space of the mounted server holding an open folder.
export function serverSpace(uri: string): ServerSpace | undefined {
  return mountedParents[uri] ? networkListing(uri)?.space : undefined;
}
export function currentListing(uri: string): Listing | undefined {
  const listing = networkListing(uri);
  if (
    visited === uri &&
    discovery.value !== uri &&
    listing?.revision === networkRevision.value
  )
    return listing;
  return undefined;
}
type ConflictChoice = "skip" | "keep" | "replace" | "merge";
type Transfer = {
  request: NetworkRequest;
  success: string;
  history?: { action: string };
  follow?: {
    tab: string;
    parent: string;
    single: boolean;
    folderTarget?: "tab" | "window";
  };
  choice?: ConflictChoice;
  templateRevision?: string;
  recreate?: NetworkRequest;
  localReplacement?: boolean;
  sourceRevision?: string;
  original?: string;
  attempt?: number;
  nestedChoice?: "replace" | "skip" | "keep";
  lastChild?: string;
  childAttempt?: number;
};
export const serverQueue = signal<Transfer[][]>([]);
export function queuedServerLabel(batch: Transfer[]): string {
  const request = batch[0].request;
  const destination =
    request.op === "upload"
      ? request.uri
      : request.op === "download"
        ? request.directory
        : request.op === "copyRemote"
          ? request.destination
          : "";
  return "Copy · " + batch.length + " · " + transferPath(request) + " → " + destination;
}
export function removeServerBatch(index: number): void {
  serverQueue.value = serverQueue.value.filter((_, i) => i !== index);
}
let transfers: Transfer[] = [];
let position = 0;
let completedImmediately: NetworkState | DesktopError | undefined;
let stoppingMove = false;
function hasMoveHistory(request: NetworkRequest): boolean {
  return (
    request.op === "restoreMove" ||
    ((request.op === "moveRemote" ||
      request.op === "moveToLocal" ||
      request.op === "moveToServer") &&
      !!(request.merge || request.replace))
  );
}
let currentRequest: NetworkRequest | undefined;
let inverse: Transfer[] = [];
let replayDirection: "" | "undo" | "redo" = "";
let mutated = false;

function replayServer(batch: Transfer[], undoing: boolean): boolean {
  if (
    discovery.value ||
    networkAction.value ||
    interrupted ||
    serverQueue.value.length
  ) {
    error.value = "Finish the current network operation first";
    return false;
  }
  replayDirection = undoing ? "undo" : "redo";
  transfers = batch;
  position = 0;
  nextTransfer();
  return true;
}
function historyAction(request: NetworkRequest, item?: Transfer): string {
  if (item?.templateRevision !== undefined) return "Create document";
  const op = request.op;
  if (op === "renameRemote") return "Rename";
  if (op === "chmodRemote") return "Change permissions";
  if (op === "trashRemote") return "Move to Trash";
  if (op === "createRemoteFolder") return "New folder";
  if (op === "createRemoteFile") return "New file";
  if (op === "linkRemote") return "Create link";
  if (op === "moveRemote" || op === "moveToServer" || op === "moveToLocal")
    return "Move";
  if (op === "upload") return "Upload";
  if (op === "download") return "Download";
  return "Copy";
}
function rememberBatch(direction: "" | "undo" | "redo", batch: Transfer[]): void {
  const downloads: string[] = [];
  let count = 0;
  let previous: Transfer["history"];
  for (const { request, history } of batch) {
    if (request.op === "removeDownload") downloads.push(request.source);
    if (history !== previous) count++;
    previous = history;
  }
  recordServerHistory(direction, {
    action: batch[0].history!.action,
    count,
    server: (undoing) => replayServer(batch, undoing),
    downloads
  });
}
function finishServerHistory(): void {
  if (inverse.length) {
    // First restore access to parent folders. Redo naturally reverses this order.
    const batch = inverse.reverse();
    rememberBatch(replayDirection, batch);
  } else if (mutated && !replayDirection) recordServerHistory("");
  inverse = [];
  replayDirection = "";
  mutated = false;
  currentRequest = undefined;
  completedImmediately = undefined;
  stoppingMove = false;
  serverHistoryPending.value = false;
}
// Local namespace paths quote literal backslashes. Server names are raw.
function localTransferName(path: string): string {
  return baseName(path).split("\\\\").join("\\");
}
function collectInverse(
  request: NetworkRequest,
  changes: NetworkChange[],
  item?: Transfer
): void {
  const start = inverse.length;
  for (const change of changes) {
    const uri = change.uri;
    const expected = change.revision;
    const success = replayDirection === "undo" ? "Redo" : "Undo";
    if (change.token && hasMoveHistory(request)) {
      // Recreating a trashed file alone would lose its original-location record.
      if (request.op === "moveToServer" && isTrashPath(parentPath(request.source)))
        continue;
      inverse.push({ request: { op: "restoreMove", uri, token: change.token }, success });
    } else if (change.token) {
      // The provider binds both paths and the expected bytes to this one-use token.
      inverse.push({
        request: { op: "restoreReplacement", uri, token: change.token },
        localReplacement: !!change.local,
        success
      });
    } else if (request.op === "chmodRemote" && change.previousMode !== undefined) {
      inverse.push({
        request: {
          op: "chmodRemote",
          uri,
          expected,
          mode: change.previousMode
        },
        success
      });
    } else if (request.op === "trashRemote" && change.digest) {
      inverse.push({
        request: { op: "restoreTrashedRemote", uri, expected, digest: change.digest },
        success
      });
    } else if (request.op === "restoreTrashedRemote") {
      inverse.push({ request: { op: "trashRemote", uri, expected }, success });
    } else if (change.digest && change.local && request.op === "download") {
      inverse.push({
        request: {
          op: "removeDownload",
          uri,
          source: change.local,
          digest: change.digest
        },
        success,
        recreate: request.merge
          ? {
              op: "download",
              uri,
              expected,
              directory: parentPath(change.local),
              name: localTransferName(change.local),
              direct: request.direct,
              verify: request.verify
            }
          : { ...request, expected }
      });
    } else if (change.digest && change.local && request.op === "moveToLocal") {
      const path = request.uri.endsWith("/") ? request.uri.slice(0, -1) : request.uri;
      inverse.push({
        request: {
          op: "moveToServer",
          uri: parentPath(path) + "/",
          name: decodeURIComponent(baseName(path)),
          source: change.local,
          digest: change.digest
        },
        success
      });
    } else if (
      change.digest &&
      request.op === "moveToServer" &&
      !isTrashPath(parentPath(request.source))
    ) {
      inverse.push({
        request: {
          op: "moveToLocal",
          uri,
          expected,
          directory: parentPath(request.source),
          name: localTransferName(request.source),
          digest: change.digest
        },
        success
      });
    } else if (request.op === "renameRemote" || request.op === "moveRemote") {
      const path = request.uri.endsWith("/") ? request.uri.slice(0, -1) : request.uri;
      const name = decodeURIComponent(baseName(path));
      if (request.op === "renameRemote")
        inverse.push({
          request: { op: "renameRemote", uri, expected, name },
          success
        });
      else
        inverse.push({
          request: {
            op: "moveRemote",
            uri,
            expected,
            name,
            destination: parentPath(path) + "/"
          },
          success
        });
    } else if (
      change.digest &&
      (request.op === "createRemoteFile" ||
        request.op === "createRemoteFolder" ||
        request.op === "linkRemote" ||
        request.op === "copyRemote" ||
        request.op === "upload")
    ) {
      let recreate: NetworkRequest = request;
      let sourceRevision = item?.sourceRevision;
      if (request.op === "copyRemote" || request.op === "upload") {
        if (request.replace) continue;
        // Redo only this new child, never a second merge of the original tree.
        if (request.merge) {
          const parent = parentPath(uri) + "/";
          const name = decodeURIComponent(baseName(uri));
          if (request.op === "upload" && change.local) {
            const stat = filesystem({ action: "stat", path: change.local });
            sourceRevision = stat.ok ? stat.entry?.revision : undefined;
            recreate = {
              op: "upload",
              source: change.local,
              uri: parent,
              name,
              direct: request.direct,
              verify: request.verify
            };
          } else if (request.op === "copyRemote" && change.origin && change.originRevision) {
            recreate = {
              op: "copyRemote",
              uri: change.origin,
              expected: change.originRevision,
              destination: parent,
              name,
              direct: request.direct,
              verify: request.verify
            };
          } else continue;
        }
      }
      inverse.push({
        request: {
          op: "removeCreatedRemote",
          uri,
          expected,
          digest: change.digest
        },
        success,
        recreate,
        sourceRevision
      });
    }
  }
  // Steps for one selected item stay adjacent, even when the batch reverses.
  // A retry keeps the same group for the remaining steps of a partial merge.
  const history = item?.history || { action: historyAction(request, item) };
  for (let i = start; i < inverse.length; i++) inverse[i].history = history;
}
let changesServer = false;
let changesLocal = false;
function beginRemote(request: NetworkRequest, success: string): boolean {
  if (discovery.value || networkAction.value) {
    error.value = "Finish the current network operation first";
    return false;
  }
  if (previewPending()) cancelPreview();
  serverBytes.value = 0;
  const result = desktopNetwork(request);
  if (!result.ok) {
    if (transfers.length)
      transferFailed(
        result.message,
        result.error === "exists",
        result.mergeable,
        result.replaceable,
        (request.op === "restoreMove" || request.op === "restoreReplacement") &&
          result.error === "invalid"
      );
    else error.value = result.message;
    return false;
  }
  serverBytes.value = result.transferred || 0;
  completedImmediately = result.pending ? undefined : result;
  currentRequest = request;
  error.value = "";
  const localReplacement =
    request.op === "restoreReplacement" && !!transfers[position - 1]?.localReplacement;
  changesLocal =
    request.op === "restoreMove" ||
    localReplacement ||
    request.op === "removeDownload" ||
    request.op === "download" ||
    request.op === "moveToLocal" ||
    request.op === "moveToServer";
  changesServer =
    !localReplacement &&
    request.op !== "removeDownload" &&
    request.op !== "download" &&
    request.op !== "openRemote" &&
    request.op !== "resolveRemote";
  if (changesServer || changesLocal) serverHistoryPending.value = true;
  networkAction.value = success;
  return true;
}
export function newFolderHere(): void {
  if (mountedParents[currentTab().cwd]) remoteName();
  else openPrompt("folder", "New Folder");
}
export function newFileHere(): void {
  if (mountedParents[currentTab().cwd]) remoteName(undefined, true);
  else openPrompt("file", "New file");
}
export function remoteName(
  item?: NetworkLocation,
  file = false,
  parent = currentTab().cwd
): void {
  const next = makeDialog("remoteName");
  if (item) {
    next.textSelection = renameSelection(item.name, item.browse);
    next.remoteItems = [item];
  }
  next.title = item ? "Rename" : file ? "New file" : "New folder";
  if (!item && parent !== currentTab().cwd) next.title += " in " + parent;
  next.text = item ? item.uri : parent;
  next.value = item ? "renameRemote" : file ? "createRemoteFile" : "createRemoteFolder";
  promptValue.value = item ? item.name : file ? "New file" : "New Folder";
  openDialog(next);
}
const missingRevision = "Refresh the server folder and select the items again.";
export function renameRemote(item: NetworkLocation | undefined, name: string): boolean {
  if (!validName(name)) return false;
  if (!item?.revision) {
    error.value = missingRevision;
    return false;
  }
  return beginRemote(
    { op: "renameRemote", uri: item.uri, expected: item.revision, name },
    "Renamed to " + name
  );
}
// GIO returns escaped URIs and may include a trailing slash for folders.
// Only decode for comparison. The host always receives the original URI.
export function serverRenamePath(uri: string): string {
  return decodeURIComponent(uri.endsWith("/") ? uri.slice(0, -1) : uri);
}
export function submitServerRenames(
  selection: Entry[],
  uris: string[],
  names: string[],
  revision: number
): string {
  if (revision !== networkRevision.value)
    return "Server listing changed. Select the items again.";
  if (discovery.value || networkAction.value || serverQueue.value.length)
    return "Finish the current network operation first";
  const tab = currentTab();
  const listing = tab.search?.remote || networkListing(tab.cwd);
  if (!listing || !mountedParents[tab.cwd])
    return "Open a mounted folder to rename items";
  const occupied: Record<string, boolean> = {};
  for (const item of listing.locations) occupied[serverRenamePath(item.uri)] = true;
  const paths = uris.map(serverRenamePath);
  for (const path of paths)
    if (!occupied[path]) return "Item no longer listed: " + path;
  if (
    selection.length !== uris.length ||
    selection.some((item, index) => item.path !== uris[index] || !item.revision)
  )
    return missingRevision;
  const plan = planRenames(paths, names, (path) => !!occupied[path]);
  if (plan.problem) return plan.problem;
  if (!plan.steps.length) return "No names will change";
  const batch: Transfer[] = plan.steps.map(({ index }) => ({
    request: {
      op: "renameRemote",
      uri: uris[index],
      expected: selection[index].revision,
      name: names[index]
    },
    success: "Renamed"
  }));
  startTransfers(batch);
  return "";
}
export function submitRemotePrompt(pane: number): boolean {
  const current = dialog.value;
  const tab = currentTab();
  if (current.kind === "permissions" && current.remoteItems) {
    if (discovery.value || networkAction.value || serverQueue.value.length) {
      dialog.value = { ...current, note: "Finish the current network operation first" };
      return true;
    }
    const tasks = permissionChanges(current, promptValue.value);
    if (tasks) {
      closeDialog();
      if (tasks.length)
        startTransfers(
          tasks.map((task) => ({
            request: {
              op: "chmodRemote",
              uri: task.path,
              expected: task.expected,
              mode: task.mode,
              fileMode: task.fileMode
            },
            success: "Changed permissions for " + task.path
          }))
        );
    }
    return true;
  }
  if (current.kind === "pattern" && mountedParents[tab.cwd]) {
    const matches = networkRows(pane, tab, networkListing(tab.cwd)).filter((item) =>
      matchSelectionPattern(
        promptValue.value,
        item.name,
        !!current.patternAccents,
        !!current.patternCase
      )
    );
    const selected: Record<string, boolean> = {};
    for (const item of matches) selected[item.uri] = true;
    const focus = matches.length ? matches[0].uri : "";
    closeDialog();
    selectRemote({ selected, focus, anchor: focus });
    return true;
  }
  if (current.kind === "document" && mountedParents[tab.cwd]) {
    const name = promptValue.value;
    if (!validName(name)) {
      dialog.value = {
        ...current,
        note: error.value
      };
      return true;
    }
    const source = current.value;
    closeDialog();
    startTransfers([
      {
        request: { op: "upload", uri: tab.cwd, source, name },
        templateRevision: current.text,
        success: "Created document"
      }
    ]);
    return true;
  }
  if (current.kind !== "remoteName") return false;
  const name = promptValue.value;
  const accepted =
    current.value === "renameRemote"
      ? renameRemote(current.remoteItems?.[0], name)
      : beginRemote(
          {
            op:
              current.value === "createRemoteFile"
                ? "createRemoteFile"
                : "createRemoteFolder",
            uri: current.text,
            name
          },
          "Created " + name
        );
  if (accepted) closeDialog();
  else dialog.value = { ...current, note: error.value };
  return true;
}
let interrupted: { owner: Dialog; batch: Transfer[]; next: number } | undefined;
function transferPath(request: NetworkRequest): string {
  if (request.op === "upload" || request.op === "moveToServer") return request.source;
  return "uri" in request ? request.uri : "";
}
function written(): string {
  return serverBytes.value ? " · " + formatSize(serverBytes.value) + " written" : "";
}
export function serverProgress(): string {
  if (!networkAction.value || !transfers.length) return "";
  const request = transfers[position - 1].request;
  const action = replayDirection
    ? replayDirection === "undo"
      ? "Undo"
      : "Redo"
    : request.op === "chmodRemote"
      ? "Changing permissions"
      : request.op === "renameRemote"
        ? "Renaming"
        : request.op === "openRemote"
          ? "Opening"
          : request.op === "deleteRemote"
            ? "Deleting"
            : request.op === "trashRemote"
              ? "Moving to Trash"
              : request.op.startsWith("move")
                ? "Moving"
                : "Copying";
  return (
    (serverPaused.value ? "Paused · " : "") +
    action +
    " " +
    position +
    " of " +
    transfers.length +
    written() +
    " · " +
    transferPath(request)
  );
}
function logTransfer(result: string): void {
  if (!transfers.length) return;
  const request = transfers[position - 1].request;
  if (request.op !== "openRemote" && request.op !== "resolveRemote")
    recordOperation(result + written() + " · " + transferPath(request));
}
function destinationName(request: NetworkRequest): string {
  const source = transferPath(request);
  const path = source.endsWith("/") ? source.slice(0, -1) : source;
  const name = baseName(path);
  return (
    ("name" in request && request.name) ||
    (path.startsWith("/") ? name : decodeURIComponent(name))
  );
}
function applyChoice(
  item: Transfer,
  mergeable: boolean,
  replaceable: boolean
): boolean {
  const request = item.request;
  if (
    !item.choice ||
    (request.op !== "copyRemote" &&
      request.op !== "moveRemote" &&
      request.op !== "download" &&
      request.op !== "upload" &&
      request.op !== "moveToLocal" &&
      request.op !== "moveToServer")
  )
    return false;
  if (item.choice === "skip") {
    logTransfer("Skipped");
    return true;
  }
  if (item.choice === "keep") {
    if ((item.attempt || 0) >= 100) return false;
    item.original = item.original || destinationName(request);
    item.attempt = (item.attempt || 0) + 1;
    request.name = duplicateName(item.original, item.attempt);
    request.merge = undefined;
    if (request.interactive) request.interactive = undefined;
    request.replace = undefined;
  } else if (item.choice === "replace" && replaceable && !request.replace)
    request.replace = true;
  else if (item.choice === "merge" && mergeable && !request.merge) {
    request.merge = true;
    request.interactive = true;
  } else return false;
  position--;
  return true;
}
// A nested conflict belongs to the running worker. Dismissing its prompt must
// cancel that worker, unlike a top-level failure where the request has ended.
let nestedPrompt: Dialog | undefined;
let answer: NetworkRequest | undefined;
function askNested(conflict: {
  id: number;
  uri: string;
  replaceable: boolean;
}): boolean {
  if (dialog.value.kind && dialog.value.kind !== "operations") return false;
  const item = transfers[position - 1];
  const uri = conflict.uri;
  const name = decodeURIComponent(baseName(uri.endsWith("/") ? uri.slice(0, -1) : uri));
  const repeated = item.lastChild === uri;
  item.lastChild = uri;
  item.childAttempt = repeated ? (item.childAttempt || 1) + 1 : 1;
  const suggested = duplicateName(name, item.childAttempt);
  const action = item.nestedChoice;
  if (
    action &&
    (action !== "replace" || conflict.replaceable) &&
    item.childAttempt <= 100
  ) {
    answer = {
      op: "pollNetwork",
      decision: {
        id: conflict.id,
        action,
        name: action === "keep" ? suggested : undefined
      }
    };
    return true;
  }
  const owner = makeDialog("serverFailure");
  owner.nestedConflict = conflict.id;
  owner.value = name;
  owner.replaceable = conflict.replaceable;
  owner.note = uri;
  owner.text = repeated
    ? "That name is taken. Enter a different name."
    : "“All” applies only to conflicts in this folder merge.";
  promptValue.value = suggested;
  nestedPrompt = owner;
  openDialog(owner);
  return true;
}
function answerNested(action: "keep" | "replace" | "skip", all: boolean): void {
  const owner = nestedPrompt;
  if (
    !owner ||
    dialog.value !== owner ||
    !owner.nestedConflict ||
    (action === "replace" && !owner.replaceable)
  )
    return;
  const item = transfers[position - 1];
  const name =
    action === "keep"
      ? all
        ? duplicateName(owner.value, item.childAttempt)
        : promptValue.value
      : undefined;
  if (
    name !== undefined &&
    (!name ||
      name === "." ||
      name === ".." ||
      name.indexOf("/") >= 0 ||
      name === owner.value ||
      name.length > 8192)
  ) {
    nestedPrompt = { ...owner, text: "Enter a different file or folder name" };
    dialog.value = nestedPrompt;
    return;
  }
  if (all) item.nestedChoice = action;
  answer = { op: "pollNetwork", decision: { id: owner.nestedConflict, action, name } };
  nestedPrompt = undefined;
  closeDialog();
}
export function repeatServerChoice(choice: ConflictChoice, all = true): void {
  if (nestedPrompt && choice !== "merge") return answerNested(choice, all);
  const job = interrupted;
  if (
    !job ||
    dialog.value !== job.owner ||
    !job.owner.value ||
    networkAction.value ||
    discovery.value
  )
    return;
  const remaining = job.next;
  const item = job.batch[job.next - 1];
  item.choice = choice;
  item.attempt = undefined;
  item.original = undefined;
  transfers = job.batch;
  position = job.next;
  if (
    applyChoice(transfers[position - 1], !!job.owner.mergeable, !!job.owner.replaceable)
  )
    job.next = position;
  else {
    transfers = [];
    return;
  }
  if (all)
    for (let i = remaining; i < job.batch.length; i++) job.batch[i].choice = choice;
  skipServerFailure();
}
function transferFailed(
  message: string,
  exists: boolean,
  mergeable = false,
  replaceable = false,
  expired = false
): void {
  // A failed rename never offers copy, merge or replacement actions.
  const op = transfers[position - 1]?.request.op;
  if (replayDirection) {
    // History never offers to replace, merge or rename an unrelated destination.
    // Leave blocked actions available for an explicit retry after a conflict.
    // An expired version cannot be retried and must not block older history.
    const pending = transfers.slice(expired ? position : position - 1);
    if (pending.length)
      rememberBatch(replayDirection === "undo" ? "redo" : "undo", pending);
    error.value = message;
    logTransfer("Failed · " + message);
    transfers = [];
    finishServerHistory();
    return;
  }
  if (op === "renameRemote" || op === "linkRemote") exists = false;
  if (
    exists &&
    transfers.length &&
    applyChoice(transfers[position - 1], mergeable, replaceable)
  )
    return;
  error.value = message;
  logTransfer("Failed · " + message);
  if (
    transfers.length &&
    (exists || position < transfers.length) &&
    (!dialog.value.kind || dialog.value.kind === "operations")
  ) {
    const owner = makeDialog("serverFailure");
    owner.text = message;
    owner.note = transferPath(transfers[position - 1].request);
    owner.index = transfers.length - position;
    if (exists) {
      owner.mergeable = mergeable;
      owner.replaceable = replaceable;
      const request = transfers[position - 1].request;
      transfers[position - 1].choice = undefined;
      owner.value = destinationName(request);
      promptValue.value = duplicateName(owner.value);
    }
    interrupted = { owner, batch: transfers, next: position };
    openDialog(owner);
  }
  transfers = [];
  if (!interrupted) finishServerHistory();
}
export function renameServerTransfer(): void {
  if (nestedPrompt) return answerNested("keep", false);
  const job = interrupted;
  if (
    !job ||
    dialog.value !== job.owner ||
    !job.owner.value ||
    networkAction.value ||
    discovery.value
  )
    return;
  const name = promptValue.value;
  if (
    !name ||
    name === "." ||
    name === ".." ||
    name.indexOf("/") >= 0 ||
    name === job.owner.value
  ) {
    job.owner = { ...job.owner, text: "Enter a different file or folder name" };
    dialog.value = job.owner;
    return;
  }
  const item = job.batch[job.next - 1];
  const request = item.request;
  if (
    request.op !== "copyRemote" &&
    request.op !== "moveRemote" &&
    request.op !== "download" &&
    request.op !== "moveToLocal" &&
    request.op !== "upload" &&
    request.op !== "moveToServer"
  )
    return;
  request.name = name;
  request.merge = undefined;
  if (request.interactive) request.interactive = undefined;
  if (request.replace) request.replace = undefined;
  job.next--;
  skipServerFailure();
}
export function skipServerFailure(): void {
  if (nestedPrompt) return answerNested("skip", false);
  const job = interrupted;
  if (!job || dialog.value !== job.owner || networkAction.value || discovery.value)
    return;
  interrupted = undefined;
  closeDialog();
  transfers = job.batch;
  position = job.next;
  nextTransfer();
}
function nextTransfer(): void {
  while (position < transfers.length) {
    const item = transfers[position++];
    const request = item.request;
    if (request.op === "upload") {
      const stat = filesystem({ action: "stat", path: request.source });
      if (
        replayDirection &&
        (!item.sourceRevision ||
          !stat.ok ||
          stat.entry?.revision !== item.sourceRevision)
      ) {
        transferFailed("The upload source changed. Select it again.", false);
        continue;
      }
      if (
        item.templateRevision !== undefined &&
        (!stat.ok ||
          stat.entry?.kind !== "file" ||
          stat.entry.link ||
          stat.entry.revision !== item.templateRevision)
      ) {
        transferFailed(
          "Template changed. Choose it again before creating the document.",
          false
        );
        continue;
      }
      if (stat.ok) item.sourceRevision = stat.entry?.revision;
    }
    if (
      beginRemote(
        request,
        item.success + ("name" in request && request.name ? " → " + request.name : "")
      )
    )
      return;
  }
  transfers = [];
  if (!interrupted) finishServerHistory();
}
function startTransfers(batch: Transfer[]): void {
  const waiting =
    !!discovery.value || !!networkAction.value || serverQueue.value.length > 0;
  if (
    waiting &&
    batch.some(
      ({ request }) =>
        request.op !== "download" &&
        request.op !== "upload" &&
        request.op !== "copyRemote"
    )
  ) {
    error.value = "Finish the current network operation first";
    return;
  }
  if (!batch.length) {
    error.value = "Select files to copy";
    return;
  }
  for (const { request } of batch) {
    if ("expected" in request && !request.expected) {
      error.value = missingRevision;
      return;
    }
    if (
      directCopy(true) &&
      (request.op === "upload" ||
        request.op === "download" ||
        request.op === "copyRemote" ||
        request.op === "moveRemote" ||
        request.op === "moveToServer" ||
        request.op === "moveToLocal")
    )
      request.direct = true;
    if (
      (request.op === "upload" || request.op === "moveToServer") &&
      isTrashPath(parentPath(request.source))
    ) {
      const info = filesystem({ action: "trashInfo", path: request.source });
      if (!info.ok || !info.path) {
        error.value = "Missing original location for " + baseName(request.source);
        return;
      }
      if (!request.name) request.name = baseName(info.path);
    }
  }
  if (verifyServerCopies.value) {
    for (const item of batch) {
      const request = item.request;
      if (
        request.op === "download" ||
        request.op === "upload" ||
        request.op === "copyRemote"
      ) {
        request.verify = true;
        item.success += " · Verified";
      }
    }
  }
  if (waiting) {
    serverQueue.value = [...serverQueue.value, batch];
    error.value = "";
    status.value = "Queued for copying · " + batch.length;
    return;
  }
  interrupted = undefined;
  transfers = batch;
  position = 0;
  nextTransfer();
}
export function uploadFiles(uri: string, paths: string[], move = false): void {
  const batch: Transfer[] = [];
  for (const source of paths)
    batch.push({
      request: { op: move ? "moveToServer" : "upload", uri, source },
      success: (move ? "Moved " : "Uploaded ") + source
    });
  startTransfers(batch);
}
export function downloadFiles(
  items: NetworkLocation[],
  directory: string,
  move = false
): void {
  if (!directory || directory.charAt(0) !== "/" || isTrashPath(directory)) {
    error.value = "Choose a local destination folder";
    return;
  }
  const batch: Transfer[] = [];
  for (const item of items) {
    if (item.link) {
      error.value = "Server links cannot be downloaded";
      return;
    }
    if (!item.file && !item.browse) {
      error.value = "Select files or folders on a mounted server";
      return;
    }
    batch.push({
      request: {
        op: move ? "moveToLocal" : "download",
        uri: item.uri,
        expected: item.revision,
        directory
      },
      success: (move ? "Moved " : "Saved ") + item.name + " to " + directory
    });
  }
  startTransfers(batch);
}
export function selectedLocations(
  tab: Tab,
  rows: NetworkLocation[]
): NetworkLocation[] {
  const state = tab.remote;
  if (!state) return [];
  return rows.filter((item) => state.selected[item.uri] === true);
}
// Keep the count tied to the rendered snapshot. A refresh can remove a selected
// URI, and a new search page or visibility setting can change the visible rows.
let summary:
  | {
      rows: NetworkLocation[];
      selection: Tab["remote"];
      totals: ListingTotals;
      single?: NetworkLocation;
      hidden: number;
    }
  | undefined;
export function mountedListingMessage(pane: number): string {
  const tab = currentTab();
  const listing = tab.search?.remote || networkListing(tab.cwd);
  if (!listing || !mountedParents[tab.cwd]) return "";
  const rows = networkRows(pane, tab, listing);
  if (!summary || summary.rows !== rows || summary.selection !== tab.remote) {
    const selected = selectedLocations(tab, rows);
    const totals = listingTotals();
    for (const item of selected.length ? selected : listing.locations)
      countItem(
        totals,
        !item.link && item.browse,
        !item.link && !!item.file,
        item.size
      );
    summary = {
      rows,
      selection: tab.remote,
      totals,
      single: selected[0],
      hidden: selected.length ? 0 : listing.locations.length - rows.length
    };
  }
  const { single, totals, hidden } = summary;
  const one = totals.count === 1 ? single : undefined;
  const message = describeItems(
    totals,
    !!single,
    tab.search?.remote ? " in search results" : "",
    hidden,
    one ? serverEntry(one) : undefined
  );
  const dimensions = one && statusFields.value[8] ? serverDimensions(one) : "";
  return dimensions ? message + " · " + dimensions : message;
}

export function markLocations(
  rows: NetworkLocation[],
  mode: string,
  index = -1,
  ctrl = false,
  shift = false
): void {
  const before = currentTab().remote;
  const focus = index >= 0 ? rows[index].uri : before?.focus || "";
  const keepAnchor = mode === "focus" ? currentTab().viewMode === "list" : shift;
  let anchor = keepAnchor && before ? before.anchor : focus;
  let start = rows.findIndex((item) => item.uri === anchor);
  if (start < 0) {
    start = index;
    anchor = focus;
  }
  const selected: Record<string, boolean> = {};
  for (let i = 0; i < rows.length; i++) {
    const uri = rows[i].uri;
    const was = !!before && before.selected[uri] === true;
    const range = i >= Math.min(index, start) && i <= Math.max(index, start);
    const mark =
      mode === "all" ||
      (mode === "invert" && !was) ||
      (mode === "focus" && was) ||
      (mode === "row" &&
        (ctrl && !shift ? (index === i ? !was : was) : range || (ctrl && was)));
    if (mark) selected[uri] = true;
  }
  selectRemote({ selected, focus, anchor });
}
type Measurement = {
  owner: Dialog;
  details: string[];
  folders: string[];
  head: number;
  seen: Record<string, boolean>;
  bytes: number;
  allocated: number | undefined;
  files: number;
  links: number;
  missed: number;
  reading: boolean;
};
let measurement: Measurement | undefined;
function countRemote(job: Measurement, item: NetworkLocation): void {
  const key = item.uri.endsWith("/") ? item.uri.slice(0, -1) : item.uri;
  if (job.seen[key]) return;
  job.seen[key] = true;
  if (item.link || item.file) {
    if (item.link) job.links++;
    else job.files++;
    if (item.size === undefined) job.missed++;
    else job.bytes += item.size;
    job.allocated = addAllocation(job.allocated, item.allocatedSize);
  } else if (item.browse) job.folders.push(item.uri);
}
function measureRemote(items: NetworkLocation[]): void {
  const job: Measurement = {
    owner: dialog.value,
    details: dialog.value.lines,
    folders: [],
    head: 0,
    seen: {},
    bytes: 0,
    allocated: 0,
    files: 0,
    links: 0,
    missed: 0,
    reading: false
  };
  for (const item of items) countRemote(job, item);
  if (items.length > 1) {
    const selection = items.map((item) => ({ ...serverEntry(item), path: item.uri }));
    showSelectionProperties(
      selection,
      ["Selected folders: " + job.folders.length],
      items
    );
    job.owner = dialog.value;
    job.details = job.owner.lines;
  }
  if (job.folders.length) measurement = job;
  else publishMeasurement(job);
}
function tickMeasurement(job: Measurement): boolean {
  const folder = job.folders[job.head];
  const reply = job.reading
    ? desktopNetwork({ op: "pollNetwork" })
    : desktopNetwork({ op: "browseMounted", uri: folder, pageSize });
  job.reading = reply.ok && reply.pending;
  discovery.value = job.reading ? folder : "";
  if (!job.reading) job.head++;
  if (!reply.ok) job.missed++;
  else if (reply.locations?.length) {
    for (const item of reply.locations) countRemote(job, item);
  } else if (job.reading) return false;
  publishMeasurement(job);
  return true;
}
function publishMeasurement(job: Measurement): void {
  const done = job.head >= job.folders.length;
  const lines = job.details.map((line) => line);
  lines.push("Files: " + job.files);
  if (job.links) lines.push("Symbolic links: " + job.links);
  appendSizes(lines, job.bytes, job.allocated, !done || job.missed > 0);
  if (job.missed) lines.push("Unavailable folders or file sizes: " + job.missed);
  job.owner = { ...job.owner, lines };
  dialog.value = job.owner;
  if (done) measurement = undefined;
}
export function remoteMenu(pane: number, x: number, y: number, index: number): void {
  const tab = currentTab();
  const items = selectedLocations(tab, networkRows(pane, tab, networkListing(tab.cwd)));
  openContextMenu(
    x,
    y,
    index,
    "remote",
    items.length === 1 && items[0].file ? items[0] : undefined
  );
}
export function remoteTrashAvailable(pane: number): boolean {
  const tab = currentTab();
  const items = selectedLocations(tab, networkRows(pane, tab, networkListing(tab.cwd)));
  return items.length > 0 && !items.some((item) => !item.canTrash);
}
export function chooseRemoteApplication(
  items: NetworkLocation[],
  changeDefault: boolean
): void {
  const choice = chooseHandler({
    op: "choose",
    uri: items[0].uri,
    offerDefault: !changeDefault
  });
  if (choice.ok && changeDefault) {
    const next = makeDialog("defaultApp");
    next.title =
      "Always open local and server files of this type with " +
      choice.handler.name +
      "?";
    next.remoteItems = items;
    next.text = items[0].uri;
    next.value = choice.handler.id;
    openDialog(next);
  } else if (choice.ok) openServerItems(items, false, choice.handler.id);
  else if (choice.error !== "cancelled") error.value = choice.message;
}
export function canEditServerPermissions(items: NetworkLocation[]): boolean {
  return (
    items.length > 0 &&
    !items.some(
      (item) => !item.canChmod || item.link || item.mode === undefined || !item.revision
    )
  );
}
export function editServerPermissions(items: NetworkLocation[]): void {
  if (!canEditServerPermissions(items)) {
    error.value = "Select server files or folders with editable Unix permissions";
    return;
  }
  if (measurement?.reading) stopDiscovery();
  measurement = undefined;
  editPermissions(
    items.map((item) => ({ ...serverEntry(item), path: item.uri })),
    items
  );
}
export function remoteCommand(pane: number, command: string): boolean {
  const tab = currentTab();
  if (!mountedParents[tab.cwd]) return false;
  const rows = networkRows(pane, tab, networkListing(tab.cwd));
  if (command === "permissions") {
    editServerPermissions(selectedLocations(tab, rows));
    return true;
  }
  if (command === "preview") {
    const items = selectedLocations(tab, rows);
    if (items.length !== 1 || !items[0].file)
      error.value = "Select one document to preview";
    else {
      const next = makeDialog("serverPreview");
      next.title = items[0].name;
      next.remoteItems = items;
      openDialog(next);
    }
    return true;
  }
  if (command === "makeLink") {
    makeServerLinks(selectedLocations(tab, rows));
    return true;
  }
  if (command === "duplicate") {
    const batch: Transfer[] = [];
    for (const item of selectedLocations(tab, rows)) {
      const destination = tab.search?.remote?.parents[item.uri] || tab.cwd;
      batch.push({
        request: {
          op: "copyRemote",
          uri: item.uri,
          expected: item.revision,
          destination,
          name: duplicateName(item.name)
        },
        success: "Copied " + item.name
      });
    }
    startTransfers(batch);
    return true;
  }
  if (command === "copy" || command === "cut") {
    const items = selectedLocations(tab, rows);
    const paths = items.map((item) => item.uri);
    if (!paths.length) return true;
    const result = writeLocations(paths, command === "cut" ? "cut" : "copy");
    error.value = result.ok ? "" : result.message;
    if (result.ok) {
      serverClipboard = { action: command, items };
      status.value = (command === "cut" ? "Cut " : "Copied ") + paths.length + " items";
    }
    return true;
  }
  if (command === "delete" || command === "trash" || command === "moveToTrash") {
    const items = selectedLocations(tab, rows);
    const canTrash = items.length > 0 && !items.some((item) => !item.canTrash);
    if (command === "moveToTrash" && !canTrash) return true;
    if (!items.length) {
      error.value = "Select items to delete";
      return true;
    }
    const next = makeDialog("delete");
    next.toTrash = command !== "delete" && canTrash;
    next.title = next.toTrash
      ? "Move to server Trash?"
      : "Delete from server permanently?";
    next.names = items.map((item) => item.uri);
    next.remoteItems = items;
    openDialog(next);
    return true;
  }
  if (command === "openWith" || command === "defaultApp") {
    const items = selectedLocations(tab, rows);
    if (command === "defaultApp" && items.length !== 1) {
      error.value = "Select one document to change its default application";
      return true;
    }
    if (!items.length || items.some((item) => !item.file)) {
      error.value = "Select documents to open";
      return true;
    }
    chooseRemoteApplication(items, command === "defaultApp");
    return true;
  }
  if (command === "download") {
    downloadFiles(selectedLocations(tab, rows), userFolder("DOWNLOAD", "Downloads"));
    return true;
  }
  if (command === "parent") {
    const items = selectedLocations(tab, rows);
    if (items.length !== 1 || !tab.search?.remote) return true;
    const uri = items[0].uri;
    const parent = resultParent(items[0], tab.cwd);
    navigateTracked(parent);
    selectRemote({ selected: { [uri]: true }, focus: uri, anchor: uri });
    reveal = { tab: tab.id, parent, uri, pane };
    visited = "";
    return true;
  }
  if (command === "properties") {
    // A new request can replace the dialog before the next network tick.
    if (measurement?.reading) stopDiscovery();
    measurement = undefined;
    const items = selectedLocations(tab, rows);
    if (!items.length) {
      openInfo("Folder properties", [
        "Location: " + tab.cwd,
        (tab.searching ? "Matches: " : "Visible items: ") + rows.length
      ]);
      if (!tab.searching)
        measureRemote([{ uri: tab.cwd, name: tab.cwd, browse: true }]);
    } else if (items.length === 1) {
      const item = items[0];
      if (item.link) {
        showRemoteLink(item);
        editPropertyName(serverEntry(item), item);
        return true;
      }
      const lines = [
        "Type: " + (item.file ? "File" : "Folder"),
        "Location: " + item.uri
      ];
      if (item.file) {
        appendSizes(lines, item.size, item.allocatedSize);
        addApplicationDetails(lines, { uri: item.uri });
      }
      if (item.mode !== undefined) lines.push("Permissions: " + permissions(item.mode));
      if (item.uid !== undefined && item.gid !== undefined)
        lines.push("Owner ID: " + item.uid + " · Group ID: " + item.gid);
      if (item.modified) lines.push("Modified: " + modifiedLabel(item.modified));
      if (item.created) lines.push("Created: " + modifiedLabel(item.created));
      if (item.accessed) lines.push("Accessed: " + modifiedLabel(item.accessed));
      if (item.changed) lines.push("Changed: " + modifiedLabel(item.changed));
      openInfo(item.name, lines);
      editPropertyName(serverEntry(item), item);
      if (item.browse) measureRemote(items);
    } else measureRemote(items);
    return true;
  }
  if (command === "selectAll" || command === "invert" || command === "unselect") {
    markLocations(rows, command === "selectAll" ? "all" : command);
    return true;
  }
  if (
    command === "bookmark" ||
    command === "open" ||
    command === "openTab" ||
    command === "openWindow"
  ) {
    const items = selectedLocations(tab, rows);
    const folders = items.filter((item) => item.browse && !item.file);
    if (command === "bookmark") {
      if (items.length && !folders.length) error.value = "Select a folder to bookmark";
      else
        addFolderBookmarks(items.length ? folders.map((item) => item.uri) : [tab.cwd]);
    } else if (command === "open" && items.length === 1) openLocation(items[0]);
    else if (command === "open" && items.length) openServerItems(items);
    else {
      const candidates = items.filter((item) => item.link || (item.browse && !item.file));
      const windows = command === "openWindow";
      if (candidates.length)
        openServerItems(candidates, false, "", windows ? "window" : "tab");
      else
        error.value = windows
          ? "Select folders to open in windows"
          : "Select folders to open in tabs";
    }
    return true;
  }
  if (command === "into") {
    const selection = selectedLocations(tab, rows);
    if (selection.length === 1 && selection[0].browse && !selection[0].file)
      pasteHere(selection[0].uri, true);
    else error.value = "Select one folder to paste into";
    return true;
  }
  return false;
}
export function deleteRemoteItems(items: NetworkLocation[], toTrash = false): void {
  const batch: Transfer[] = [];
  for (const item of items)
    batch.push({
      request: {
        op: toTrash ? "trashRemote" : "deleteRemote",
        uri: item.uri,
        expected: item.revision
      },
      success: (toTrash ? "Moved to server Trash: " : "Deleted ") + item.name
    });
  startTransfers(batch);
}
export function makeServerLinks(items: NetworkLocation[], folder = ""): void {
  const tab = currentTab();
  const batch: Transfer[] = [];
  const reserved: Record<string, boolean> = {};
  for (const item of items) {
    if (!item.revision) {
      error.value = missingRevision;
      return;
    }
    const destination = folder || tab.search?.remote?.parents[item.uri] || tab.cwd;
    const existing = networkListing(destination)?.locations || [];
    let index = 1;
    let name = "Link to " + item.name;
    while (
      reserved[destination + "/" + name] ||
      existing.some((entry) => entry.name === name)
    ) {
      index++;
      name = "Link " + index + " to " + item.name;
    }
    reserved[destination + "/" + name] = true;
    batch.push({
      request: {
        op: "linkRemote",
        uri: item.uri,
        expected: item.revision,
        destination,
        name
      },
      success: "Created link"
    });
  }
  if (batch.length) startTransfers(batch);
  else error.value = "Select items to link";
}
function transferOnServer(
  items: NetworkLocation[],
  destination: string,
  move: boolean
): void {
  const batch: Transfer[] = [];
  for (const item of items)
    batch.push({
      request: {
        op: move ? "moveRemote" : "copyRemote",
        uri: item.uri,
        expected: item.revision,
        destination
      },
      success: (move ? "Moved " : "Copied ") + item.name
    });
  startTransfers(batch);
}
export function transferRemote(
  pane: number,
  destination: string,
  move: boolean
): boolean {
  const tab = currentTab();
  const sourceRemote = !!mountedParents[tab.cwd];
  const targetRemote = !!mountedParents[destination];
  if (!sourceRemote && !targetRemote) return false;
  if (targetRemote && sourceRemote) {
    transferOnServer(
      selectedLocations(tab, networkRows(pane, tab, networkListing(tab.cwd))),
      destination,
      move
    );
    return true;
  }
  if (sourceRemote)
    downloadFiles(
      selectedLocations(tab, networkRows(pane, tab, networkListing(tab.cwd))),
      destination,
      move
    );
  else {
    const items = targets();
    if (
      items.some((item) => item.link || (item.kind !== "file" && item.kind !== "dir"))
    ) {
      error.value = "Select files or folders without links to upload";
      return true;
    }
    uploadFiles(
      destination,
      items.map((item) => entryPath(tab, item)),
      move
    );
  }
  return true;
}
// The desktop clipboard carries only URIs. Reuse the original selections
// only when the action and every URI still match our own offer.
let serverClipboard: { action: string; items: NetworkLocation[] } | undefined;
export function pasteHere(
  destination = currentTab().cwd,
  server = !!mountedParents[destination]
): void {
  const data = readLocations();
  if (!data.ok) {
    error.value = data.message;
    return;
  }
  if (
    serverClipboard &&
    (data.action !== serverClipboard.action ||
      data.paths.length !== serverClipboard.items.length ||
      serverClipboard.items.some((item, index) => item.uri !== data.paths[index]))
  )
    serverClipboard = undefined;
  pasteLocations(
    data.paths,
    destination,
    data.action === "cut",
    server,
    serverClipboard?.items
  );
}
export function pasteLocations(
  paths: string[],
  destination: string,
  cut: boolean,
  server: boolean,
  selection?: NetworkLocation[]
): void {
  const local = paths.filter((path) => path.charAt(0) === "/");
  if (!server && local.length === paths.length) {
    pastePaths(local, cut, destination);
    return;
  }
  if (!server && (destination.charAt(0) !== "/" || isTrashPath(destination))) {
    error.value = "Choose a local folder or a mounted server";
    return;
  }
  if (!server && local.length) {
    error.value = "Paste local and remote selections separately";
    return;
  }
  const batch: Transfer[] = [];
  for (let i = 0; i < paths.length; i++) {
    const path = paths[i];
    if (selection && selection[i]?.uri !== path) {
      error.value = missingRevision;
      return;
    }
    const source = selection
      ? { uri: path, expected: selection[i].revision }
      : { uri: path };
    if (path.charAt(0) === "/")
      batch.push({
        request: {
          op: cut ? "moveToServer" : "upload",
          uri: destination,
          source: path
        },
        success: (cut ? "Moved " : "Uploaded ") + path
      });
    else if (server)
      batch.push({
        request: { op: cut ? "moveRemote" : "copyRemote", ...source, destination },
        success: (cut ? "Moved " : "Copied ") + path
      });
    else
      batch.push({
        request: {
          op: cut ? "moveToLocal" : "download",
          ...source,
          directory: destination
        },
        success: (cut ? "Moved to " : "Saved to ") + destination
      });
  }
  startTransfers(batch);
}
export function openRemoteTab(item: NetworkLocation, parent: string): void {
  if (!mountedParents[parent] || (!item.link && (!item.browse || item.file))) return;
  openServerItems([item], false, "", "tab");
}
export function openServerItems(
  items: NetworkLocation[],
  confirmed: boolean = false,
  handler = "",
  folderTarget?: "tab" | "window"
): void {
  const folders = items.filter((item) => item.browse && !item.file && !item.link);
  const documents = items.filter((item) => item.file && !item.link);
  const links = items.filter((item) => item.link && item.revision);
  if (
    !items.length ||
    folders.length + documents.length + links.length !== items.length ||
    (handler && (folders.length || links.length)) ||
    (folderTarget && documents.length)
  ) {
    error.value = "Select server items again before opening them";
    return;
  }
  if (!confirmed && items.length > 5) {
    const request = makeDialog("openMany");
    request.remoteItems = items;
    request.value = handler;
    request.folderTarget = folderTarget;
    request.title =
      "Open " + items.length + (folders.length || links.length ? " items?" : " documents?");
    request.text = "This may open several application windows or tabs.";
    openDialog(request);
    return;
  }
  const batch: Transfer[] = [];
  for (const item of links) {
    const tab = currentTab();
    batch.push({
      request: { op: "resolveRemote", uri: item.uri, expected: item.revision || "" },
      follow: {
        tab: tab.id,
        parent: tab.cwd,
        single: items.length === 1,
        folderTarget
      },
      success: "Resolved " + item.name
    });
  }
  for (const item of documents)
    batch.push({
      request: handler
        ? { op: "openRemote", uri: item.uri, handler }
        : { op: "openRemote", uri: item.uri },
      success: "Opened " + item.name
    });
  if (batch.length) {
    startTransfers(batch);
    if (!networkAction.value || transfers !== batch) return;
  }
  if (folders.length) {
    const parent = currentTab().cwd;
    for (const item of folders) {
      networkNames[item.uri] = item.name;
      mountedParents[item.uri] = resultParent(item, parent);
    }
    openFolderBatch(
      folders.map((item) => item.uri),
      folderTarget === "window",
      true
    );
  }
}
function showRemoteLink(item: NetworkLocation): void {
  const lines = ["Type: Symbolic link", "Location: " + item.uri];
  appendSizes(lines, item.size, item.allocatedSize);
  if (item.linkTarget) lines.push("Target: " + item.linkTarget);
  if (item.modified) lines.push("Modified: " + modifiedLabel(item.modified));
  openInfo(item.name, lines);
}
export function openLocation(item: NetworkLocation): void {
  if (item.link || item.file) {
    openServerItems([item]);
  } else if (item.browse && mountedParents[currentTab().cwd]) {
    visitMounted(item.uri, item.name, resultParent(item, currentTab().cwd));
  } else if (item.browse) {
    networkNames[item.uri] = item.name;
    navigateTracked(item.uri);
  } else enterLocation(item.uri);
}
// Promote only the ancestors of opened matches to navigation history.
function resultParent(item: NetworkLocation, root: string): string {
  const results = currentTab().search?.remote;
  if (!results || !results.parents[item.uri]) return root;
  let at = results.parents[item.uri];
  while (at !== root && results.parents[at]) {
    mountedParents[at] = results.parents[at];
    networkNames[at] = results.names[at];
    at = results.parents[at];
  }
  return results.parents[item.uri];
}

let runningSearch: RemoteResults | undefined;
export function stopRemoteSearch(): void {
  const search = currentTab().search;
  if (!search?.remote) return;
  if (runningSearch === search.remote) stopDiscovery();
  search.head = search.pending.length;
  search.remote.message = "Search stopped. Results may be incomplete.";
}

function searchMounted(tab: Tab, results: RemoteResults): boolean {
  const search = tab.search;
  if (!search) return false;
  if (results.revision !== networkRevision.value) {
    runSearch(tab.searchQuery, tab.recursive);
    return true;
  }
  if (search.head >= search.pending.length) return false;
  const folder = search.pending[search.head];
  const reply = discovery.value
    ? desktopNetwork({ op: "pollNetwork" })
    : desktopNetwork({ op: "browseMounted", uri: folder, pageSize });
  if (reply.ok && reply.pending) {
    const started = !discovery.value;
    runningSearch = results;
    discovery.value = folder;
    if (!reply.locations?.length) return started;
  } else {
    runningSearch = undefined;
    discovery.value = "";
    search.head++;
  }
  if (!reply.ok) {
    search.skipped++;
    results.message = search.skipped + " folders skipped. " + reply.message;
    return true;
  }
  for (const item of reply.locations) {
    if (
      (!tab.showHidden && isHidden(item.name, !!item.file)) ||
      item.uri === tab.cwd ||
      results.parents[item.uri]
    )
      continue;
    const recurse = tab.recursive && item.browse && !item.file;
    const match = searchMatches(
      search.query,
      item.name,
      search.accents,
      search.sensitive
    );
    if (!match && !recurse) continue;
    results.parents[item.uri] = folder;
    if (recurse) {
      results.names[item.uri] = item.name;
      search.pending.push(item.uri);
    }
    if (match) results.locations.push(item);
  }
  return true;
}

export function stopDiscovery(): void {
  answer = undefined;
  nestedPrompt = undefined;
  if (networkAction.value) {
    if (stoppingMove) return;
    if (!betweenItems) {
      logTransfer("Cancellation requested");
      if (currentRequest && hasMoveHistory(currentRequest)) {
        // A stopped move may have already published files. Drain the worker's
        // final receipt before refreshing the folders or starting another job.
        const reply = completedImmediately || desktopNetwork({ op: "cancelNetwork" });
        completedImmediately = reply.ok && reply.pending ? undefined : reply;
        stoppingMove = true;
        resetPause();
        return;
      }
      desktopNetwork({ op: "cancelNetwork" });
    } else recordOperation("Cancelled remaining server transfers");
    resetPause();
    networkAction.value = "";
    transfers = [];
    finishServerHistory();
    if (changesServer) networkRevision.value++;
    if (changesLocal) localFilesChanged();
    return;
  }
  if (!discovery.value || cancelling) return;
  runningSearch = undefined;
  pages = [];
  const reply = desktopNetwork({ op: "cancelNetwork" });
  cancelling = reply.ok && reply.pending;
  if (!cancelling) discovery.value = "";
}
// A mounted search may have thousands of results. Rescan them only when
// the selection or the visible rows change, never on each animation frame.
let inspected:
  | {
      selection: Tab["remote"];
      rows: NetworkLocation[];
      length: number;
      item?: NetworkLocation;
    }
  | undefined;
export function tickNetwork(
  otherPath: string = "",
  inspect = false,
  pane = 0,
  visibleItems: NetworkLocation[] = []
): boolean {
  const tab = currentTab();
  const explicit = dialog.value.kind === "serverPreview";
  let target = explicit ? dialog.value.remoteItems?.[0] : undefined;
  if (!explicit && inspect && mountedParents[tab.cwd] && tab.remote) {
    const rows = networkRows(pane, tab, networkListing(tab.cwd));
    if (
      !inspected ||
      inspected.selection !== tab.remote ||
      inspected.rows !== rows ||
      inspected.length !== rows.length
    ) {
      const items = selectedLocations(tab, rows);
      inspected = {
        selection: tab.remote,
        rows,
        length: rows.length,
        item: items.length === 1 ? items[0] : undefined
      };
    }
    target = inspected.item;
  } else inspected = undefined;
  if (measurement && previewPending()) cancelPreview();
  const changed = previewPending() ? false : tickListing(otherPath);
  const available =
    !changed &&
    !networkAction.value &&
    !discovery.value &&
    !cancelling &&
    !measurement &&
    !interrupted;
  const previewChanged = tickPreview(target, explicit, available);
  return (
    tickServerItems(visibleItems, available && !previewChanged) ||
    previewChanged ||
    changed
  );
}
function tickListing(otherPath: string): boolean {
  if (interrupted) {
    if (dialog.value === interrupted.owner) return false;
    interrupted = undefined;
    finishServerHistory();
  }
  if (networkAction.value) {
    if (nestedPrompt) {
      if (dialog.value === nestedPrompt) return false;
      stopDiscovery();
      return true;
    }
    if (betweenItems) {
      if (serverPaused.value) return false;
      resetPause();
      networkAction.value = "";
      nextTransfer();
      return true;
    }
    const decision = answer;
    answer = undefined;
    const state = decision
      ? desktopNetwork(decision)
      : completedImmediately
        ? completedImmediately
        : pauseChanged
          ? desktopNetwork({ op: "pollNetwork", paused: serverPaused.value })
          : desktopNetwork({ op: "pollNetwork" });
    if (!decision) pauseChanged = false;
    if (decision && !state.ok && state.error === "invalid") {
      stopDiscovery();
      error.value = state.message;
      return true;
    }
    let skipped = 0;
    if (state.ok) {
      skipped = state.skipped || 0;
      const bytes = state.transferred || 0;
      const changed = bytes !== serverBytes.value;
      if (changed) serverBytes.value = bytes;
      if (!stoppingMove && state.collision && !serverPaused.value)
        return askNested(state.collision);
      if (state.pending) return changed && dialog.value.kind === "operations";
    }
    const transfer = transfers[position - 1];
    const request = currentRequest;
    if (state.historyIncomplete || state.changes?.length) mutated = true;
    if (request && state.changes?.length)
      collectInverse(request, state.changes, transfer);
    if (state.ok) {
      if (
        (changesServer || changesLocal) &&
        (request?.op !== "chmodRemote" || state.changes?.length)
      )
        mutated = true;
      if (
        (request?.op === "removeCreatedRemote" || request?.op === "removeDownload") &&
        transfer?.recreate
      ) {
        inverse.push({
          request: transfer.recreate,
          success: "Redo",
          history: transfer.history,
          sourceRevision: transfer.sourceRevision
        });
      }
      status.value = networkAction.value + (skipped ? " · Skipped: " + skipped : "");
      if (
        request &&
        (request.op === "download" || request.op === "upload" || request.op === "copyRemote") &&
        request.replace &&
        !state.changes?.some((change) => !!change.token)
      )
        status.value += " · Undo unavailable for this replacement";
      if (state.historyIncomplete) status.value += " · Undo unavailable for this move";
      const follow = transfer?.follow;
      if (follow) {
        const target = state.locations[0];
        if (target?.file && follow.folderTarget) {
          // A folder-only command must never launch a linked document.
          error.value = "The server link points to a file. Choose Open to open it.";
        } else if (target?.file) {
          transfers.push({
            request: { op: "openRemote", uri: target.uri },
            success: "Opened " + target.name
          });
        } else if (target?.browse) {
          // A link back to an ancestor must not introduce a parent cycle.
          if (!mountedParents[target.uri] && target.uri !== follow.parent) {
            networkNames[target.uri] = target.name;
            mountedParents[target.uri] = follow.parent;
          }
          const here = currentTab();
          if (follow.folderTarget === "window") openFolderBatch([target.uri], true);
          else if (follow.folderTarget === "tab" || !follow.single) openFolderTab(target.uri);
          else if (here.id === follow.tab && here.cwd === follow.parent)
            navigateTracked(target.uri);
        } else error.value = "The server link has no file or folder target";
      }
      if (
        request?.op === "moveToServer" &&
        isTrashPath(parentPath(request.source)) &&
        !skipped
      ) {
        const cleanup = filesystem({ action: "forget", path: request.source });
        if (!cleanup.ok)
          error.value =
            "Moved to server, but could not remove the Trash record. " +
            cleanup.message;
      }
      logTransfer(status.value);
    } else if (stoppingMove) {
      status.value = replayDirection ? networkAction.value + " cancelled" : "Move cancelled";
      if (state.error !== "cancelled") error.value = state.message;
      if (state.historyIncomplete) status.value += " · Undo unavailable for this move";
      logTransfer(status.value);
    } else
      transferFailed(
        state.message + (state.historyIncomplete ? " · Undo unavailable for this move" : ""),
        state.error === "exists",
        state.mergeable,
        state.replaceable
      );
    if (stoppingMove) {
      if (replayDirection) {
        const remaining = transfers.slice(state.ok ? position : position - 1);
        if (remaining.length)
          rememberBatch(replayDirection === "undo" ? "redo" : "undo", remaining);
      }
      transfers = [];
    }
    if (changesServer) networkRevision.value++;
    if (changesLocal) localFilesChanged();
    if (serverPaused.value && position < transfers.length) {
      betweenItems = true;
      return true;
    }
    resetPause();
    networkAction.value = "";
    if (transfers.length) nextTransfer();
    else if (!interrupted) finishServerHistory();
    return true;
  }
  if (
    serverQueue.value.length &&
    !discovery.value &&
    !cancelling &&
    !measurement &&
    (!dialog.value.kind || dialog.value.kind === "operations")
  ) {
    transfers = serverQueue.value[0];
    removeServerBatch(0);
    position = 0;
    nextTransfer();
    return true;
  }
  if (measurement) {
    // Paging changes the dialog object but keeps the same selection snapshot.
    if (
      measurement.owner.propertySelection &&
      measurement.owner.propertySelection === dialog.value.propertySelection
    )
      measurement.owner = dialog.value;
    if (dialog.value !== measurement.owner) {
      if (measurement.reading) stopDiscovery();
      measurement = undefined;
    } else if (measurement.reading || (!discovery.value && !cancelling))
      return tickMeasurement(measurement);
  }
  const tab = currentTab();
  const results = tab.search?.remote;
  const path = tab.cwd;
  const primary = isNetwork(path) ? path : isNetwork(otherPath) ? otherPath : "";
  const secondary =
    !results &&
    primary &&
    primary !== otherPath &&
    isNetwork(otherPath) &&
    visited === primary &&
    revision === networkRevision.value &&
    networkListing(primary)?.revision === revision &&
    networkListing(otherPath)?.revision !== revision;
  const uri = secondary ? otherPath : primary;
  if (
    discovery.value &&
    (runningSearch !== results || (!results && discovery.value !== uri))
  )
    stopDiscovery();
  if (cancelling) {
    const state = desktopNetwork({ op: "pollNetwork" });
    if (state.ok && state.pending) return false;
    cancelling = false;
    discovery.value = "";
  }
  if (results) {
    visited = "";
    return searchMounted(tab, results);
  }
  if (!uri) {
    visited = "";
    return false;
  }
  const fresh = secondary
    ? discovery.value !== uri
    : visited !== uri || revision !== networkRevision.value;
  if (!fresh && !discovery.value) return false;
  if (!desktopCapabilities().network) return false;
  if (fresh && discovery.value) {
    stopDiscovery();
    return true;
  }
  visited = primary;
  revision = networkRevision.value;
  if (fresh) pages = [];
  const result = fresh
    ? mountedParents[uri]
      ? desktopNetwork({
          op: "browseMounted",
          uri,
          pageSize,
          space: desktopCapabilities().serverSpace || undefined
        })
      : desktopNetwork({ op: "browseNetwork", uri })
    : desktopNetwork({ op: "pollNetwork" });
  // Keep the previous folder snapshot available while the next one is read.
  // Only sort and publish once, so entries stay still during selection.
  if (result.ok && (!result.pending || mountedParents[uri]) && result.locations?.length)
    for (const location of result.locations) pages.push(location);
  if (result.ok && result.pending) {
    discovery.value = uri;
    return fresh;
  }
  discovery.value = "";
  const last = networkListing(uri);
  const listing: Listing = result.ok
    ? { locations: pages, message: "" }
    : { locations: last ? last.locations : [], message: result.message };
  pages = [];
  if (result.ok) listing.space = result.space;
  listing.revision = revision;
  remember(uri, listing);
  if (reveal && reveal.tab === tab.id && reveal.parent === uri) {
    const target = reveal;
    reveal = undefined;
    if (result.ok && tab.remote?.focus === target.uri) {
      const rows = networkRows(target.pane, tab, listing);
      const index = rows.findIndex((item) => item.uri === target.uri);
      if (index >= 0) focus("network-item-" + target.pane + "-" + index);
      else {
        markLocations(rows, "unselect");
        error.value = "The item is no longer in this folder";
      }
    }
  }
  return true;
}
