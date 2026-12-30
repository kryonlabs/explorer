import * as rules from "./network-rules.c";
import { remoteSelection } from "./selection.c";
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
import type { NetworkRequest, NetworkLocation } from "ziran/desktop/desktop";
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
import type { Tab } from "./store";
import { enterLocation } from "./devices";
import * as core from "./network-core.c";
export type ServerSpace = { size: number; free: number };
export type Listing = {
  locations: NetworkLocation[];
  message: string;
  revision?: number;
  space?: ServerSpace;
};
export type ConflictChoice = "skip" | "keep" | "replace" | "merge";
export type Transfer = {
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
const serverBytes = signal(0);
export const serverPaused = signal(false);
export const networkAction = signal("");
export const discovery = signal("");
const cache = signal<Record<string, Listing>>({});
export const serverQueue = signal<Transfer[][]>([]);
export const queuedServerLabel = rules.queuedServerLabel;
export const canEditServerPermissions = rules.canEditServerPermissions;

core.bindNetwork(
  {
    remoteSelection,
    renameSelection,
    directCopy,
    serverEntry,
    serverDimensions,
    cancelPreview,
    previewPending,
    tickPreview,
    tickServerItems,
    filesystem,
    focus,
    chooseHandler,
    desktopCapabilities,
    desktopNetwork,
    readLocations,
    writeLocations,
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
    networkNames,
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
    caseSensitive,
    isHidden,
    enterLocation,
    serverBytes,
    serverPaused,
    networkAction,
    discovery,
    cache,
    serverQueue,
    queuedServerLabel: rules.queuedServerLabel,
    hasMoveHistory: rules.hasMoveHistory,
    historyAction: rules.historyAction,
    transferPath: rules.transferPath,
    canEditServerPermissions: rules.canEditServerPermissions,
    pausable: rules.pausable,
    selectedLocations: rules.selectedLocations,
    canTrashItems: rules.canTrashItems,
    decodeURIComponent: (text: string) => decodeURIComponent(text),
    renamePlan: (paths: string[], names: string[], occupied: Record<string, boolean>) =>
      planRenames(paths, names, (path) => !!occupied[path]),
    replayCallback: (batch: Transfer[]) => (undoing: boolean) =>
      core.replayServer(batch, undoing)
  },
  {
    pauseChanged: false,
    betweenItems: false,
    recentFolders: [],
    sorted: [],
    reveal: undefined,
    visited: "",
    revision: -1,
    cancelling: false,
    pageSize: 512,
    pages: [],
    transfers: [],
    position: 0,
    completedImmediately: undefined,
    stoppingMove: false,
    currentRequest: undefined,
    inverse: [],
    replayDirection: "",
    mutated: false,
    changesServer: false,
    changesLocal: false,
    missingRevision: "Refresh the server folder and select the items again.",
    interrupted: undefined,
    nestedPrompt: undefined,
    answer: undefined,
    summary: undefined,
    measurement: undefined,
    serverClipboard: undefined,
    runningSearch: undefined,
    inspected: undefined
  }
);

export function canPauseServer(): boolean {
  return core.canPauseServer();
}

export function toggleServerPause(): void {
  core.toggleServerPause();
}

export function networkRows(
  pane: number,
  tab: Tab,
  listing?: Listing
): NetworkLocation[] {
  return core.networkRows(pane, tab, listing);
}

export function networkListing(uri: string): Listing | undefined {
  return core.networkListing(uri);
}

export function serverSpace(uri: string): ServerSpace | undefined {
  return core.serverSpace(uri);
}

export function currentListing(uri: string): Listing | undefined {
  return core.currentListing(uri);
}

export function removeServerBatch(index: number): void {
  core.removeServerBatch(index);
}

export function newFolderHere(): void {
  core.newFolderHere();
}

export function newFileHere(): void {
  core.newFileHere();
}

export function remoteName(
  item?: NetworkLocation,
  file = false,
  parent = currentTab().cwd
): void {
  core.remoteName(item, file, parent);
}

export function renameRemote(item: NetworkLocation | undefined, name: string): boolean {
  return core.renameRemote(item, name);
}

export function serverRenamePath(uri: string): string {
  return core.serverRenamePath(uri);
}

export function submitServerRenames(
  selection: Entry[],
  uris: string[],
  names: string[],
  revision: number
): string {
  return core.submitServerRenames(selection, uris, names, revision);
}

export function submitRemotePrompt(pane: number): boolean {
  return core.submitRemotePrompt(pane);
}

export function serverProgress(): string {
  return core.serverProgress();
}

export function repeatServerChoice(choice: ConflictChoice, all = true): void {
  core.repeatServerChoice(choice, all);
}

export function renameServerTransfer(): void {
  core.renameServerTransfer();
}

export function skipServerFailure(): void {
  core.skipServerFailure();
}

export function uploadFiles(uri: string, paths: string[], move = false): void {
  core.uploadFiles(uri, paths, move);
}

export function downloadFiles(
  items: NetworkLocation[],
  directory: string,
  move = false
): void {
  core.downloadFiles(items, directory, move);
}

export function selectedLocations(
  tab: Tab,
  rows: NetworkLocation[]
): NetworkLocation[] {
  return rules.selectedLocations(tab, rows);
}

export function mountedListingMessage(pane: number): string {
  return core.mountedListingMessage(pane);
}

export function markLocations(
  rows: NetworkLocation[],
  mode: string,
  index = -1,
  ctrl = false,
  shift = false
): void {
  core.markLocations(rows, mode, index, ctrl, shift);
}

export function remoteMenu(pane: number, x: number, y: number, index: number): void {
  core.remoteMenu(pane, x, y, index);
}

export function remoteTrashAvailable(pane: number): boolean {
  return core.remoteTrashAvailable(pane);
}

export function chooseRemoteApplication(
  items: NetworkLocation[],
  changeDefault: boolean
): void {
  core.chooseRemoteApplication(items, changeDefault);
}

export function editServerPermissions(items: NetworkLocation[]): void {
  core.editServerPermissions(items);
}

export function remoteCommand(pane: number, command: string): boolean {
  return core.remoteCommand(pane, command);
}

export function deleteRemoteItems(items: NetworkLocation[], toTrash = false): void {
  core.deleteRemoteItems(items, toTrash);
}

export function makeServerLinks(items: NetworkLocation[], folder = ""): void {
  core.makeServerLinks(items, folder);
}

export function transferRemote(
  pane: number,
  destination: string,
  move: boolean
): boolean {
  return core.transferRemote(pane, destination, move);
}

export function pasteHere(
  destination = currentTab().cwd,
  server = !!mountedParents[destination]
): void {
  core.pasteHere(destination, server);
}

export function pasteLocations(
  paths: string[],
  destination: string,
  cut: boolean,
  server: boolean,
  selection?: NetworkLocation[]
): void {
  core.pasteLocations(paths, destination, cut, server, selection);
}

export function openRemoteTab(item: NetworkLocation, parent: string): void {
  core.openRemoteTab(item, parent);
}

export function openServerItems(
  items: NetworkLocation[],
  confirmed: boolean = false,
  handler = "",
  folderTarget?: "tab" | "window"
): void {
  core.openServerItems(items, confirmed, handler, folderTarget);
}

export function openLocation(item: NetworkLocation): void {
  core.openLocation(item);
}

export function stopRemoteSearch(): void {
  core.stopRemoteSearch();
}

export function stopDiscovery(): void {
  core.stopDiscovery();
}

export function tickNetwork(
  otherPath: string = "",
  inspect = false,
  pane = 0,
  visibleItems: NetworkLocation[] = []
): boolean {
  return core.tickNetwork(otherPath, inspect, pane, visibleItems);
}
