import type { Entry, ListResult, SortMode } from "./model";
import type { Directory } from "ziran/namespace/directory";
import type { FileEntry } from "ziran/namespace/filesystem";
export function bindModel(provider: object): void;
export function joinPath(base: string, name: string): string;
export function lastOf(text: string, token: string): number;
export function parentPath(path: string): string;
export function baseName(path: string): string;
export function hiddenNames(folder: string): Record<string, boolean>;
export function isHidden(
  name: string,
  file?: boolean,
  names?: Record<string, boolean>
): boolean;
export function fileEntry(item: FileEntry, path?: string): Entry;
export function directoryEntries(
  directory: Directory,
  trash: boolean,
  sort?: SortMode,
  reverse?: boolean,
  showHidden?: boolean
): Entry[];
export function listDir(path: string, showHidden: boolean): ListResult;
export function toLower(text: string): string;
export function matchPattern(pattern: string, name: string): boolean;
export function matchSelectionPattern(
  pattern: string,
  name: string,
  accents: boolean,
  sensitive: boolean
): boolean;
export function searchKey(value: string, accents: boolean, sensitive: boolean): string;
export function searchMatches(
  query: string,
  name: string,
  accents: boolean,
  sensitive: boolean
): boolean;
export function showThumbnail(entry: Entry): boolean;
export function canReadImage(entry: Entry): boolean;
export function byteCount(size: number): string;
export function formatSize(size: number): string;
export function propertySize(size: number): string;
export function addAllocation(
  total: number | undefined,
  bytes: number | undefined
): number | undefined;
export function appendSizes(
  lines: string[],
  size: number | undefined,
  allocated: number | undefined,
  partial?: boolean
): void;
export function sortedEntries(
  entries: Entry[],
  mode: SortMode,
  reverse: boolean
): Entry[];
export function permissions(mode: number | undefined): string;
export function modifiedLabel(seconds: number | undefined): string;
