import type { NetworkLocation } from "ziran/desktop/desktop";
import type { Tab } from "./store";
import type { Entry } from "./model";
import type { Listing, ServerSpace, Transfer, ConflictChoice } from "./network";
export function bindNetwork(provider: object): void;
export function canPauseServer(): boolean;
export function toggleServerPause(): void;
export function networkRows(
  pane: number,
  tab: Tab,
  listing?: Listing
): NetworkLocation[];
export function networkListing(uri: string): Listing | undefined;
export function serverSpace(uri: string): ServerSpace | undefined;
export function currentListing(uri: string): Listing | undefined;
export function removeServerBatch(index: number): void;
export function replayServer(batch: Transfer[], undoing: boolean): boolean;
export function newFolderHere(): void;
export function newFileHere(): void;
export function remoteName(
  item?: NetworkLocation,
  file?: boolean,
  parent?: string
): void;
export function renameRemote(item: NetworkLocation | undefined, name: string): boolean;
export function serverRenamePath(uri: string): string;
export function submitServerRenames(
  selection: Entry[],
  uris: string[],
  names: string[],
  revision: number
): string;
export function submitRemotePrompt(pane: number): boolean;
export function serverProgress(): string;
export function repeatServerChoice(choice: ConflictChoice, all?: boolean): void;
export function renameServerTransfer(): void;
export function skipServerFailure(): void;
export function uploadFiles(uri: string, paths: string[], move?: boolean): void;
export function downloadFiles(
  items: NetworkLocation[],
  directory: string,
  move?: boolean
): void;
export function mountedListingMessage(pane: number): string;
export function markLocations(
  rows: NetworkLocation[],
  mode: string,
  index?: number,
  ctrl?: boolean,
  shift?: boolean
): void;
export function remoteMenu(pane: number, x: number, y: number, index: number): void;
export function remoteTrashAvailable(pane: number): boolean;
export function chooseRemoteApplication(
  items: NetworkLocation[],
  changeDefault: boolean
): void;
export function editServerPermissions(items: NetworkLocation[]): void;
export function remoteCommand(pane: number, command: string): boolean;
export function deleteRemoteItems(items: NetworkLocation[], toTrash?: boolean): void;
export function makeServerLinks(items: NetworkLocation[], folder?: string): void;
export function transferRemote(
  pane: number,
  destination: string,
  move: boolean
): boolean;
export function pasteHere(
  destination?: string,
  server?: boolean
): void;
export function pasteLocations(
  paths: string[],
  destination: string,
  cut: boolean,
  server: boolean,
  selection?: NetworkLocation[]
): void;
export function openRemoteTab(item: NetworkLocation, parent: string): void;
export function openServerItems(
  items: NetworkLocation[],
  confirmed?: boolean,
  handler?: string,
  folderTarget?: "tab" | "window"
): void;
export function openLocation(item: NetworkLocation): void;
export function stopRemoteSearch(): void;
export function stopDiscovery(): void;
export function tickNetwork(
  otherPath?: string,
  inspect?: boolean,
  pane?: number,
  visibleItems?: NetworkLocation[]
): boolean;
import type { NetworkState } from "./network";
export function initializeNetwork(): NetworkState;
export function networkValue<K extends keyof NetworkState>(key: K): NetworkState[K];
