import type { Tab } from "./store";
import type { Entry } from "./model";
import type { NetworkRequest, NetworkLocation } from "ziran/desktop/desktop";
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

import { initializeNetwork } from "./network-core.c";
export type NetworkState = {
  serverPaused: { value: boolean };
  networkAction: { value: string };
  discovery: { value: string };
  serverQueue: { value: Transfer[][] };
};
const state = initializeNetwork();
export const serverPaused = state.serverPaused;
export const networkAction = state.networkAction;
export const discovery = state.discovery;
export const serverQueue = state.serverQueue;
export { selectedLocations, queuedServerLabel, canEditServerPermissions } from "./network-rules.c";
export {
  canPauseServer,
  toggleServerPause,
  networkListing,
  serverSpace,
  currentListing,
  removeServerBatch,
  newFolderHere,
  newFileHere,
  renameRemote,
  serverRenamePath,
  submitServerRenames,
  submitRemotePrompt,
  serverProgress,
  renameServerTransfer,
  skipServerFailure,
  mountedListingMessage,
  remoteMenu,
  remoteTrashAvailable,
  chooseRemoteApplication,
  editServerPermissions,
  remoteCommand,
  transferRemote,
  openRemoteTab,
  openLocation,
  stopRemoteSearch,
  stopDiscovery,
} from "./network-core.c";

// ZX requires fixed arity at the C boundary. C supplies all defaults.
import * as core from "./network-core.c";
export function networkRows(
  pane: number,
  tab: Tab,
  listing?: Listing
): NetworkLocation[] {
  return core.networkRows(pane, tab, listing);
}

export function remoteName(
  item?: NetworkLocation,
  file?: boolean,
  parent?: string
): void {
  core.remoteName(item, file, parent);
}

export function repeatServerChoice(choice: ConflictChoice, all?: boolean): void {
  core.repeatServerChoice(choice, all);
}

export function uploadFiles(uri: string, paths: string[], move?: boolean): void {
  core.uploadFiles(uri, paths, move);
}

export function downloadFiles(
  items: NetworkLocation[],
  directory: string,
  move?: boolean
): void {
  core.downloadFiles(items, directory, move);
}

export function markLocations(
  rows: NetworkLocation[],
  mode: string,
  index?: number,
  ctrl?: boolean,
  shift?: boolean
): void {
  core.markLocations(rows, mode, index, ctrl, shift);
}

export function deleteRemoteItems(items: NetworkLocation[], toTrash?: boolean): void {
  core.deleteRemoteItems(items, toTrash);
}

export function makeServerLinks(items: NetworkLocation[], folder?: string): void {
  core.makeServerLinks(items, folder);
}

export function pasteHere(
  destination?: string,
  server?: boolean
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

export function openServerItems(
  items: NetworkLocation[],
  confirmed?: boolean,
  handler?: string,
  folderTarget?: "tab" | "window"
): void {
  core.openServerItems(items, confirmed, handler, folderTarget);
}

export function tickNetwork(
  otherPath?: string,
  inspect?: boolean,
  pane?: number,
  visibleItems?: NetworkLocation[]
): boolean {
  return core.tickNetwork(otherPath, inspect, pane, visibleItems);
}
