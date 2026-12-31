import { initializeModel } from "./model-state.c";
export { extension, entryType, isTextEntry } from "./file-type.c";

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

const state = initializeModel();
export const binarySizes = state.binarySizes;
export const caseSensitive = state.caseSensitive;
export const dateStyles = state.dateStyles;
export const dateFormat = state.dateFormat;
export const customDate = state.customDate;
export const serverThumbnails = state.serverThumbnails;
export const thumbnails = state.thumbnails;
export const thumbnailLimit = state.thumbnailLimit;
export const showEmblems = state.showEmblems;
export const showHighlights = state.showHighlights;
export const foldersFirst = state.foldersFirst;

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
