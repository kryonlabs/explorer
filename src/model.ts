import { namespaceRequest } from "ziran/namespace/namespace";

// Model types and pure helpers for the Explorer port. Filesystem access goes
// through the namespace C service; this layer only formats and filters.

export type SortMode = "name" | "size" | "type";
export type ViewMode = "icons" | "list" | "compact";
export type Kind = "dir" | "file" | "other";

export type Entry = {
  name: string;
  kind: Kind;
  size: number;
  path?: string;
};

export type ListResult = {
  ok: boolean;
  entries: Entry[];
  error: string;
};

export const LIST_LIMIT = 4096;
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

export function isHidden(name: string): boolean {
  return name.length > 0 && name.charAt(0) === ".";
}

export function listDir(path: string, showHidden: boolean): ListResult {
  const reply = namespaceRequest({ op: "list", path: path });
  if (!reply.ok) {
    return { ok: false, entries: [], error: reply.message };
  }
  const raw = reply.entries === undefined ? [] : reply.entries;
  const entries: Entry[] = [];
  for (let i = 0; i < raw.length && entries.length < LIST_LIMIT; i++) {
    const item = raw[i];
    if (!showHidden && isHidden(item.name)) {
      continue;
    }
    const kind: Kind =
      item.kind === "directory" ? "dir" : item.kind === "file" ? "file" : "other";
    entries.push({ name: item.name, kind: kind, size: item.size });
  }
  return { ok: true, entries: entries, error: "" };
}

export function toLower(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    out += code >= 65 && code <= 90 ? String.fromCharCode(code + 32) : text.charAt(i);
  }
  return out;
}

export function compareText(a: string, b: string): number {
  const lowA = toLower(a);
  const lowB = toLower(b);
  const shared = lowA.length < lowB.length ? lowA.length : lowB.length;
  for (let i = 0; i < shared; i++) {
    const left = lowA.charCodeAt(i);
    const right = lowB.charCodeAt(i);
    if (left !== right) {
      return left < right ? -1 : 1;
    }
  }
  if (lowA.length === lowB.length) {
    return 0;
  }
  return lowA.length < lowB.length ? -1 : 1;
}

function compareEntries(a: Entry, b: Entry, mode: SortMode): number {
  if (a.kind === "dir" && b.kind !== "dir") {
    return -1;
  }
  if (a.kind !== "dir" && b.kind === "dir") {
    return 1;
  }
  if (mode === "size") {
    if (a.size !== b.size) {
      return a.size < b.size ? -1 : 1;
    }
    return compareText(a.name, b.name);
  }
  if (mode === "type") {
    const typeOrder = compareText(extension(a.name), extension(b.name));
    if (typeOrder !== 0) {
      return typeOrder;
    }
    return compareText(a.name, b.name);
  }
  return compareText(a.name, b.name);
}

function mergeSorted(
  left: Entry[],
  right: Entry[],
  mode: SortMode,
  reverse: boolean
): Entry[] {
  const out: Entry[] = [];
  let at = 0;
  let other = 0;
  while (at < left.length && other < right.length) {
    let order = compareEntries(left[at], right[other], mode);
    if (reverse) {
      order = -order;
    }
    if (order <= 0) {
      out.push(left[at]);
      at++;
    } else {
      out.push(right[other]);
      other++;
    }
  }
  while (at < left.length) {
    out.push(left[at]);
    at++;
  }
  while (other < right.length) {
    out.push(right[other]);
    other++;
  }
  return out;
}

export function sortEntries(
  entries: Entry[],
  mode: SortMode,
  reverse: boolean
): Entry[] {
  let runs: Entry[][] = [];
  for (let i = 0; i < entries.length; i++) {
    const single: Entry[] = [];
    single.push(entries[i]);
    runs.push(single);
  }
  while (runs.length > 1) {
    const merged: Entry[][] = [];
    for (let i = 0; i + 1 < runs.length; i += 2) {
      merged.push(mergeSorted(runs[i], runs[i + 1], mode, reverse));
    }
    if (runs.length % 2 === 1) {
      merged.push(runs[runs.length - 1]);
    }
    runs = merged;
  }
  return runs.length === 1 ? runs[0] : [];
}

// fnmatch subset: `*`, `?` and character ranges, case-insensitive like GTK.
export function matchPattern(pattern: string, name: string): boolean {
  const lowPattern = toLower(pattern);
  const lowName = toLower(name);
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
        other++;
        continue;
      }
      if (token === "[") {
        const close = lowPattern.indexOf("]", at + 1);
        if (close > at + 1) {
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
      starred++;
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

export function containsText(haystack: string, needle: string): boolean {
  const lowHay = toLower(haystack);
  const lowNeedle = toLower(needle);
  if (lowNeedle.length === 0) {
    return true;
  }
  for (let at = 0; at + lowNeedle.length <= lowHay.length; at++) {
    let matched = true;
    for (let i = 0; i < lowNeedle.length; i++) {
      if (lowHay.charAt(at + i) !== lowNeedle.charAt(i)) {
        matched = false;
        break;
      }
    }
    if (matched) {
      return true;
    }
  }
  return false;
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

export function formatSize(size: number): string {
  if (size < 1000) {
    return Math.floor(size) + " bytes";
  }
  const units = ["kB", "MB", "GB", "TB"];
  let value = size;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value = value / 1000;
    unit++;
  }
  const whole = Math.floor(value);
  const tenth = Math.floor((value - whole) * 10);
  return whole + "." + tenth + " " + units[unit];
}
