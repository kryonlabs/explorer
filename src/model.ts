import * as core from "./model.c";
export { extension, entryType, isTextEntry } from "./file-type.c";
import { zoneDate } from "ziran/lua/os";
import { signal, localTime } from "ziran";
import { filesystem, FileEntry } from "ziran/namespace/filesystem";
import {
  openDirectory,
  closeDirectory,
  tickDirectory, Directory
} from "ziran/namespace/directory";

export type SortMode =
  | "name"
  | "size"
  | "type"
  | "modified"
  | "deleted"
  | "created"
  | "accessed"
  | "changed"
  | "extension"
  | "permissions"
  | "owner"
  | "group"
  | "links"
  | "location"
  | "original";
export type ViewMode = "icons" | "list" | "compact";
export type Kind = "dir" | "file" | "other";

export type Entry = {
  depth?: number;
  expanded?: boolean;
  name: string;
  kind: Kind;
  size: number;
  allocatedSize?: number;
  id?: string;
  revision?: string;
  mode?: number;
  modified?: number;
  owner?: string;
  group?: string;
  uid?: number;
  gid?: number;
  created?: number;
  accessed?: number;
  changed?: number;
  links?: number;
  link?: boolean;
  // Presentation only. All destructive operations still receive the link.
  targetPath?: string;
  targetFolder?: boolean;
  targetRevision?: string;
  deleted?: number;
  original?: string;
  path?: string;
};

export type ListResult = {
  ok: boolean;
  entries: Entry[];
  error: string;
};

export const binarySizes = signal(false);
export const caseSensitive = signal(false);
export const dateStyles = [
  "YYYY-MM-DD",
  "DD/MM/YYYY",
  "MM/DD/YYYY",
  "Custom",
  "Simple",
  "Short",
  "Long",
  "ISO 8601",
  "Custom with relative dates"
];
export const dateFormat = signal(0);
export const customDate = signal("%Y-%m-%d %H:%M:%S");
export const serverThumbnails = signal(false);
export const thumbnails = signal(true);
export const thumbnailLimit = signal(32);
export const showEmblems = signal(true);
export const showHighlights = signal(true);

export const foldersFirst = signal(true);

core.bindModel({
  filesystem, openDirectory, tickDirectory, closeDirectory, localTime, zoneDate,
  now: () => Date.now(),
  character: (code: number) => String.fromCharCode(code),
  compare: (a: string, b: string) => a === b ? 0 : a < b ? -1 : 1,
  binarySizes, caseSensitive, dateFormat, customDate, thumbnails, thumbnailLimit,
  foldersFirst
});

export const joinPath = core.joinPath;
export const lastOf = core.lastOf;
export const parentPath = core.parentPath;
export const baseName = core.baseName;
export const hiddenNames = core.hiddenNames;
export function isHidden(
  name: string,
  file?: boolean,
  names?: Record<string, boolean>
): boolean {
  return core.isHidden(name, file, names);
}
export function fileEntry(item: FileEntry, path?: string): Entry {
  return core.fileEntry(item, path);
}
export function directoryEntries(
  directory: Directory,
  trash: boolean,
  sort?: SortMode,
  reverse?: boolean,
  showHidden?: boolean
): Entry[] {
  return core.directoryEntries(directory, trash, sort, reverse, showHidden);
}
export function listDir(path: string, showHidden: boolean): ListResult {
  return core.listDir(path, showHidden);
}
export const toLower = core.toLower;
export const matchPattern = core.matchPattern;
export const matchSelectionPattern = core.matchSelectionPattern;
export const searchKey = core.searchKey;
export const searchMatches = core.searchMatches;
export const showThumbnail = core.showThumbnail;
export const canReadImage = core.canReadImage;
export const byteCount = core.byteCount;
export const formatSize = core.formatSize;
export const propertySize = core.propertySize;
export const addAllocation = core.addAllocation;
export function appendSizes(
  lines: string[],
  size: number | undefined,
  allocated: number | undefined,
  partial?: boolean
): void {
  core.appendSizes(lines, size, allocated, partial);
}
export function sortedEntries(
  entries: Entry[],
  mode: SortMode,
  reverse: boolean
): Entry[] {
  return core.sortedEntries(entries, mode, reverse);
}
export const permissions = core.permissions;
export const modifiedLabel = core.modifiedLabel;
