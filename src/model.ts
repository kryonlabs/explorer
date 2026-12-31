import * as core from "./model.c";
export { extension, entryType, isTextEntry } from "./file-type.c";
import { zoneDate } from "ziran/lua/os";
import { signal, localTime } from "ziran";
import { filesystem } from "ziran/namespace/filesystem";
import {
  openDirectory,
  closeDirectory,
  tickDirectory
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
  filesystem,
  openDirectory,
  tickDirectory,
  closeDirectory,
  localTime,
  zoneDate,
  now: () => Date.now(),
  binarySizes,
  caseSensitive,
  dateFormat,
  customDate,
  thumbnails,
  thumbnailLimit,
  foldersFirst
});

export {
  joinPath,
  lastOf,
  parentPath,
  baseName,
  hiddenNames,
  isHidden,
  fileEntry,
  directoryEntries,
  listDir,
  toLower,
  matchPattern,
  matchSelectionPattern,
  searchKey,
  searchMatches,
  showThumbnail,
  canReadImage,
  byteCount,
  formatSize,
  propertySize,
  addAllocation,
  appendSizes,
  sortedEntries,
  permissions,
  modifiedLabel
} from "./model.c";
