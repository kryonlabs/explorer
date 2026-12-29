import { zoneDate } from "ziran/lua/os";
import { offset } from "./rename";
import { transform } from "ziran/text/standards";
import { signal, localTime } from "ziran";
import { filesystem, FileEntry } from "ziran/namespace/filesystem";
import {
  openDirectory,
  closeDirectory,
  tickDirectory,
  Directory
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
  deleted?: number;
  original?: string;
  path?: string;
};

export type ListResult = {
  ok: boolean;
  entries: Entry[];
  error: string;
};

const TEXT_TYPES =
  ".txt .md .log .json .ts .tsx .js .jsx .c .h .css .html .xml .yaml .yml .toml .ini .conf .sh .lua .py .rs .go .java .sql .csv";
const IMAGE_TYPES = ".png .jpg .jpeg .gif .webp .bmp .svg .tiff .avif .ico";
const AUDIO_TYPES = ".mp3 .ogg .wav .flac .opus .m4a";
const VIDEO_TYPES = ".mp4 .mkv .webm .avi .mov";
const ARCHIVE_TYPES = ".zip .tar .gz .xz .bz2 .7z .rar";

export function joinPath(base: string, name: string): string {
  if (base === "/") {
    return "/" + name;
  }
  return base + "/" + name;
}

export function lastOf(text: string, token: string): number {
  let found = -1;
  for (let i = 0; i < text.length; i++) {
    if (text.charAt(i) === token) {
      found = i;
    }
  }
  return found;
}

export function parentPath(path: string): string {
  const cut = lastOf(path, "/");
  if (cut <= 0) {
    return "/";
  }
  return path.slice(0, cut);
}

export function baseName(path: string): string {
  if (path === "/") {
    return "/";
  }
  return path.slice(lastOf(path, "/") + 1);
}

// Read once per listing or search page. Names are literal, including spaces.
export function hiddenNames(folder: string): Record<string, boolean> {
  const names: Record<string, boolean> = {};
  const result = filesystem({ action: "text", path: joinPath(folder, ".hidden") });
  if (result.ok && result.text) {
    for (const name of result.text.split("\n")) if (name) names["/" + name] = true;
  }
  return names;
}

export function isHidden(
  name: string,
  file = false,
  names?: Record<string, boolean>
): boolean {
  return (
    name.startsWith(".") || (file && name.endsWith("~")) || names?.["/" + name] === true
  );
}

export function fileEntry(item: FileEntry): Entry {
  return {
    name: item.name,
    kind: item.kind === "directory" ? "dir" : item.kind === "file" ? "file" : "other",
    size: item.size,
    allocatedSize: item.allocatedSize,
    id: item.id,
    revision: item.revision,
    link: item.link,
    mode: item.mode,
    owner: item.owner,
    group: item.group,
    uid: item.uid,
    gid: item.gid,
    created: item.created,
    accessed: item.accessed,
    changed: item.changed,
    links: item.links,
    modified: item.modified
  };
}

export function directoryEntries(
  directory: Directory,
  trash: boolean,
  sort?: SortMode,
  reverse = false,
  showHidden = true
): Entry[] {
  const names = showHidden || trash ? undefined : hiddenNames(directory.path);
  const entries: Entry[] = [];
  for (let i = 0; i < directory.entries.length; i++) {
    const item = directory.entries[i];
    if (names && isHidden(item.name, item.kind === "file", names)) continue;
    const entry = fileEntry(item);
    if (trash) {
      const path = joinPath(directory.path, item.name);
      const info = filesystem({ action: "trashInfo", path: path, expected: item.id });
      entry.path = path;
      if (info.ok && info.path !== undefined) {
        entry.deleted = info.deleted;
        entry.original = info.path;
        entry.name = baseName(info.path);
      }
    }
    entries.push(entry);
  }
  return sort === undefined ? entries : sortedEntries(entries, sort, reverse);
}

// One-shot callers such as tree expansion release their cursor immediately.
export function listDir(path: string, showHidden: boolean): ListResult {
  const model = openDirectory(path, { hidden: showHidden });
  while (model.loading) {
    tickDirectory(model, 0);
  }
  const entries = directoryEntries(model, false, undefined, false, showHidden);
  closeDirectory(model);
  return { ok: model.error === "", entries: entries, error: model.error };
}

export function toLower(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    out += code >= 65 && code <= 90 ? String.fromCharCode(code + 32) : text.charAt(i);
  }
  return out;
}

// fnmatch subset: `*`, `?` and character ranges, case-insensitive like GTK.
export function matchPattern(pattern: string, name: string): boolean {
  return glob(searchKey(pattern, true, false), searchKey(name, true, false));
}
// Thunar's Select by Pattern uses only * and ?. Brackets are filename text.
export function matchSelectionPattern(
  pattern: string,
  name: string,
  accents: boolean,
  sensitive: boolean
): boolean {
  return glob(
    searchKey(pattern, accents, sensitive),
    searchKey(name, accents, sensitive),
    false
  );
}
function glob(lowPattern: string, lowName: string, ranges = true): boolean {
  let at = 0;
  let other = 0;
  let star = -1;
  let starred = 0;
  while (other < lowName.length) {
    if (at < lowPattern.length) {
      const token = lowPattern.charAt(at);
      if (token === "*") {
        star = at;
        starred = other;
        at++;
        continue;
      }
      if (token === "?") {
        at++;
        other = offset(lowName, other, 1, false);
        continue;
      }
      if (ranges && token === "[") {
        let close = at + 1;
        while (close < lowPattern.length && lowPattern.charAt(close) !== "]") close++;
        if (close < lowPattern.length && close > at + 1) {
          const matched = matchRange(
            lowPattern.slice(at + 1, close),
            lowName.charAt(other)
          );
          if (matched) {
            at = close + 1;
            other++;
            continue;
          }
        }
      } else if (token === lowName.charAt(other)) {
        at++;
        other++;
        continue;
      }
    }
    if (star >= 0) {
      at = star + 1;
      starred = offset(lowName, starred, 1, false);
      other = starred;
      continue;
    }
    return false;
  }
  while (at < lowPattern.length && lowPattern.charAt(at) === "*") {
    at++;
  }
  return at === lowPattern.length;
}

function matchRange(range: string, token: string): boolean {
  let negated = false;
  let body = range;
  if (body.charAt(0) === "!" || body.charAt(0) === "^") {
    negated = true;
    body = body.slice(1);
  }
  let found = false;
  let at = 0;
  while (at < body.length) {
    if (at + 2 < body.length && body.charAt(at + 1) === "-") {
      const low = body.charCodeAt(at);
      const high = body.charCodeAt(at + 2);
      const code = token.charCodeAt(0);
      if (code >= low && code <= high) {
        found = true;
      }
      at += 3;
    } else {
      if (body.charAt(at) === token) {
        found = true;
      }
      at++;
    }
  }
  return negated ? !found : found;
}

// The normalized search key never replaces the actual filename or path.
export function searchKey(value: string, accents: boolean, sensitive: boolean): string {
  let ascii = true;
  for (let i = 0; i < value.length; i++)
    if (value.charCodeAt(i) > 127) {
      ascii = false;
      break;
    }
  if (ascii) return sensitive ? value : toLower(value);
  const folded = sensitive ? value : transform(value, 4);
  if (accents) return transform(folded, 1);
  const decomposed = transform(folded, 0);
  let text = "";
  for (let i = 0; i < decomposed.length; i++) {
    const c = decomposed.charCodeAt(i);
    if (
      (c >= 0x300 && c <= 0x36f) ||
      (c >= 0x1ab0 && c <= 0x1aff) ||
      (c >= 0x1dc0 && c <= 0x1dff) ||
      (c >= 0x20d0 && c <= 0x20ff) ||
      (c >= 0xfe20 && c <= 0xfe2f)
    )
      continue;
    text += decomposed.charAt(i);
  }
  return transform(text, 1);
}
export function searchMatches(
  query: string,
  name: string,
  accents: boolean,
  sensitive: boolean
): boolean {
  const key = searchKey(name, accents, sensitive);
  if (
    query.indexOf("*") >= 0 ||
    query.indexOf("?") >= 0 ||
    (query.indexOf("[") >= 0 && query.indexOf("]") > query.indexOf("["))
  )
    return glob(query, key);
  // Thunar checks each space-separated word against the same filename.
  if (query.indexOf(" ") < 0) return key.indexOf(query) >= 0;
  let start = 0;
  for (let end = 0; end <= query.length; end++) {
    if (end < query.length && query.charAt(end) !== " ") continue;
    if (start < end && key.indexOf(query.slice(start, end)) < 0) return false;
    start = end + 1;
  }
  return true;
}

export function extension(name: string): string {
  const cut = lastOf(name, ".");
  if (cut <= 0) {
    return "";
  }
  return toLower(name.slice(cut));
}

function inTypeList(entry: Entry, list: string): boolean {
  if (entry.kind !== "file") {
    return false;
  }
  const ext = extension(entry.name);
  if (ext.length === 0) {
    return false;
  }
  const padded = list + " ";
  return padded.indexOf(ext + " ") >= 0;
}

export function entryType(entry: Entry): string {
  if (entry.link && entry.kind === "other") return "Symbolic link";
  if (entry.kind === "dir") {
    return "Folder";
  }
  if (entry.kind === "other") {
    return "Special";
  }
  if (inTypeList(entry, IMAGE_TYPES)) {
    return "Image";
  }
  if (inTypeList(entry, AUDIO_TYPES)) {
    return "Audio";
  }
  if (inTypeList(entry, VIDEO_TYPES)) {
    return "Video";
  }
  if (inTypeList(entry, ARCHIVE_TYPES)) {
    return "Archive";
  }
  if (extension(entry.name) === ".pdf") {
    return "PDF document";
  }
  if (inTypeList(entry, TEXT_TYPES)) {
    return "Text document";
  }
  const ext = extension(entry.name);
  return ext.length > 0 ? ext.slice(1) + " file" : "File";
}

export function isTextEntry(entry: Entry): boolean {
  return entry.kind === "file" && inTypeList(entry, TEXT_TYPES);
}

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
export function showThumbnail(entry: Entry): boolean {
  return thumbnails.value && canReadImage(entry);
}
export function canReadImage(entry: Entry): boolean {
  return (
    entry.kind === "file" &&
    entry.size <= thumbnailLimit.value * 1048576 &&
    entryType(entry) === "Image"
  );
}
export const showEmblems = signal(true);
export const showHighlights = signal(true);

export function byteCount(size: number): string {
  return size === 1 ? "1 byte" : Math.floor(size) + " bytes";
}

export function formatSize(size: number): string {
  const base = binarySizes.value ? 1024 : 1000;
  if (size < base) return byteCount(size);
  const units = binarySizes.value
    ? ["bytes", "KiB", "MiB", "GiB", "TiB", "PiB"]
    : ["bytes", "kB", "MB", "GB", "TB", "PB"];
  let value = size;
  let unit = 0;
  while (value >= base && unit < units.length - 1) {
    value = value / base;
    unit++;
  }
  const tenths = Math.round(value * 10);
  return Math.floor(tenths / 10) + "." + (tenths % 10) + " " + units[unit];
}

export function propertySize(size: number): string {
  const short = formatSize(size);
  if (short === byteCount(size)) return short;
  const digits = String(size);
  let grouped = "";
  for (let i = 0; i < digits.length; i++) {
    if (i && (digits.length - i) % 3 === 0) grouped += ",";
    grouped += digits.charAt(i);
  }
  return short + " (" + grouped + " bytes)";
}

// A missing allocation is different from a sparse file with zero blocks.
export function addAllocation(
  total: number | undefined,
  bytes: number | undefined
): number | undefined {
  if (total === undefined || bytes === undefined || total + bytes > 9007199254740991)
    return undefined;
  return total + bytes;
}

export function appendSizes(
  lines: string[],
  size: number | undefined,
  allocated: number | undefined,
  partial = false
): void {
  if (size !== undefined)
    lines.push((partial ? "Partial size: " : "Size: ") + propertySize(size));
  if (!partial && allocated !== undefined)
    lines.push("Size on disk: " + propertySize(allocated));
}

// File names sort by text segments, dots, and numbers. Compare the number of
// leading zeros only when the rest of the names match, including extensions.
function naturalKey(value: string, sensitive: boolean): string {
  const name = searchKey(value, true, sensitive);
  let key = "";
  let padding = "";
  let i = 0;
  while (i < name.length) {
    const code = name.charCodeAt(i);
    if (code === 46) {
      key += "\u0002";
      i++;
      continue;
    }
    if (code < 48 || code > 57) {
      // Keep literal control characters distinct from the sort separators.
      if (code <= 5) {
        key += "\u0005" + name.charAt(i++);
        continue;
      }
      const from = i;
      let nonAscii = false;
      while (i < name.length) {
        const c = name.charCodeAt(i);
        if (c <= 5 || c === 46 || (c >= 48 && c <= 57)) break;
        if (c > 127) nonAscii = true;
        i++;
      }
      const text = name.slice(from, i);
      const base = nonAscii ? searchKey(text, false, true) : text;
      key += base === text ? text : base + "\u0004" + text;
      continue;
    }
    const digits = i;
    while (i < name.length && name.charCodeAt(i) >= 48 && name.charCodeAt(i) <= 57) i++;
    let start = digits;
    while (start < i - 1 && name.charAt(start) === "0") start++;
    if (start > digits) padding += String.fromCharCode(64 + start - digits);
    // Compare significant length before digits, even beyond integer precision.
    key += "\u0003" + String.fromCharCode(64 + i - start) + name.slice(start, i);
  }
  return padding ? key + "\u0001" + padding : key;
}

export const foldersFirst = signal(true);

function sortNumber(entry: Entry, mode: SortMode): number {
  if (mode === "size") return entry.kind === "dir" ? 0 : entry.size;
  if (mode === "permissions") return (entry.mode || 0) & 4095;
  if (mode === "links") return entry.links || 0;
  if (mode === "deleted") return entry.deleted || 0;
  if (mode === "created") return entry.created || 0;
  if (mode === "accessed") return entry.accessed || 0;
  if (mode === "changed") return entry.changed || 0;
  if (mode === "modified") return entry.modified || 0;
  return 0;
}
function sortText(entry: Entry, mode: SortMode, sensitive: boolean): string {
  let text = "";
  if (mode === "owner") text = entry.owner || "" + (entry.uid || 0);
  if (mode === "group") text = entry.group || "" + (entry.gid || 0);
  if (mode === "type") text = entryType(entry);
  if (mode === "extension" && entry.kind !== "dir") text = extension(entry.name);
  if (mode === "location") text = parentPath(entry.path || "");
  if (mode === "original") text = entry.original || "";
  return text ? naturalKey(text, sensitive) : "";
}

export function sortedEntries(
  entries: Entry[],
  mode: SortMode,
  reverse: boolean
): Entry[] {
  const sensitive = caseSensitive.value;
  const rows = entries.map((entry) => ({
    entry,
    name: naturalKey(entry.name, sensitive),
    type: sortText(entry, mode, sensitive),
    amount: sortNumber(entry, mode)
  }));
  const groupFolders = foldersFirst.value;
  rows.sort((a, b) => {
    if (groupFolders && (a.entry.kind === "dir") !== (b.entry.kind === "dir"))
      return a.entry.kind === "dir" ? -1 : 1;
    const direction = reverse ? -1 : 1;
    if (a.amount !== b.amount) return (a.amount < b.amount ? -1 : 1) * direction;
    if (a.type !== b.type) return (a.type < b.type ? -1 : 1) * direction;
    if (a.name !== b.name) return (a.name < b.name ? -1 : 1) * direction;
    if (a.entry.name === b.entry.name) return 0;
    // Resolve case-only ties with the lowercase spelling first.
    return (a.entry.name > b.entry.name ? -1 : 1) * direction;
  });
  return rows.map((row) => row.entry);
}

export function permissions(mode: number | undefined): string {
  if (mode === undefined) return "";
  let result = "";
  for (let i = 0; i < 9; i++) {
    const enabled = (mode & (256 >> i)) !== 0;
    if (i % 3 === 2 && (mode & (2048 >> Math.floor(i / 3))) !== 0) {
      result += i === 8 ? (enabled ? "t" : "T") : enabled ? "s" : "S";
    } else result += enabled ? "rwx".charAt(i % 3) : "-";
  }
  return result;
}

// Count local calendar days, including leap days and daylight-saving changes.
function calendarDay(seconds: number): number {
  const date = localTime(seconds);
  const year = date.month <= 2 ? date.year - 1 : date.year;
  const month = date.month <= 2 ? date.month + 9 : date.month - 3;
  return (
    365 * year +
    Math.floor(year / 4) -
    Math.floor(year / 100) +
    Math.floor(year / 400) +
    Math.floor((153 * month + 2) / 5) +
    date.day
  );
}
export function modifiedLabel(seconds: number | undefined): string {
  if (seconds === undefined) return "";
  const style = dateFormat.value;
  if (style === 4 || style === 5 || style === 8) {
    const age = calendarDay(Math.floor(Date.now() / 1000)) - calendarDay(seconds);
    if (age >= 0 && age < 7) {
      const day =
        age === 0 ? "Today" : age === 1 ? "Yesterday" : zoneDate("%A", seconds);
      return style === 4 ? day : day + " at " + zoneDate("%H:%M", seconds);
    }
  }
  const pattern =
    style === 3 || style === 8
      ? customDate.value
      : style === 4
        ? "%x"
        : style === 5
          ? "%x %H:%M"
          : style === 6
            ? "%A, %B %d, %Y %H:%M:%S"
            : style === 7
              ? "%FT%T%z"
              : "";
  if (pattern) {
    const formatted = zoneDate(pattern, seconds);
    return typeof formatted === "string" ? formatted : "";
  }
  const value = localTime(seconds);
  const month = twoDigits(value.month);
  const day = twoDigits(value.day);
  const date =
    dateFormat.value === 1
      ? day + "/" + month + "/" + value.year
      : dateFormat.value === 2
        ? month + "/" + day + "/" + value.year
        : value.year + "-" + month + "-" + day;
  return date + " " + twoDigits(value.hour) + ":" + twoDigits(value.minute);
}

function twoDigits(value: number): string {
  return value < 10 ? "0" + value : "" + value;
}
