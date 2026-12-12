import { signal } from "ziran";
import type { ImageHandle } from "ziran";
import {
  desktopArtwork,
  desktopCapabilities,
  desktopRequest
} from "ziran/desktop/desktop";
import {
  currentTab,
  entryPath,
  previewFocused,
  selectedEntry,
  clickRow
} from "./store";
import { entryType } from "./model";

type Artwork = {
  key: string;
  path: string;
  size: number;
  thumbnail: boolean;
  image?: ImageHandle;
  error: string;
  ready: boolean;
};
const cache = signal<Artwork[]>([]);
export const imagePreview = signal("");
export const imageRevision = signal("");
export const previewScale = signal(100);
export const previewFit = signal(true);
export const PREVIEW_SIZE = 512;

export function artworkKey(
  path: string,
  revision: string,
  size: number,
  thumbnail: boolean
): string {
  return path.length + ":" + path + ":" + revision + ":" + size + ":" + thumbnail;
}

export function artwork(
  path: string,
  revision: string,
  size: number,
  thumbnail: boolean
): Artwork | undefined {
  const key = artworkKey(path, revision, size, thumbnail);
  for (let i = 0; i < cache.value.length; i++) {
    if (cache.value[i].key === key) {
      return cache.value[i];
    }
  }
  return undefined;
}

// Called by visible controls after layout. Host requests run in the frame,
// never in the row renderer, and the bounded cache owns every image handle.
export function requestArtwork(
  path: string,
  revision: string,
  size: number,
  thumbnail: boolean
): void {
  if (artwork(path, revision, size, thumbnail) !== undefined) {
    return;
  }
  const next = cache.value.map((item) => item);
  if (next.length >= 96) {
    const old = next[0];
    if (old.image !== undefined) {
      desktopRequest({ op: "release", image: old.image });
    }
    const kept: Artwork[] = [];
    for (let i = 1; i < next.length; i++) {
      kept.push(next[i]);
    }
    cache.value = kept;
  }
  const list = cache.value.map((item) => item);
  list.push({
    key: artworkKey(path, revision, size, thumbnail),
    path: path,
    size: size,
    thumbnail: thumbnail,
    error: "",
    ready: false
  });
  cache.value = list;
}

export function tickArtwork(): boolean {
  let pending = false;
  for (let i = 0; i < cache.value.length; i++) {
    pending = pending || !cache.value[i].ready;
  }
  if (!pending) {
    return false;
  }
  const caps = desktopCapabilities();
  let changed = false;
  let budget = 2;
  const next = cache.value.map((item) => item);
  for (let i = 0; i < next.length && budget > 0; i++) {
    const item = next[i];
    if (item.ready) {
      continue;
    }
    budget--;
    changed = true;
    if ((item.thumbnail && !caps.thumbnails) || (!item.thumbnail && !caps.icons)) {
      next[i] = { ...item, ready: true, error: "Artwork unavailable on this host" };
      continue;
    }
    const reply = desktopArtwork({
      op: item.thumbnail ? "thumbnail" : "icon",
      path: item.path,
      size: item.size
    });
    next[i] = reply.ok
      ? { ...item, ready: true, image: reply.image }
      : { ...item, ready: true, error: reply.message };
  }
  if (changed) {
    cache.value = next;
  }
  return changed;
}

export function previewSelection(): void {
  const entry = selectedEntry();
  if (entry === undefined || entryType(entry) !== "Image") {
    previewFocused();
    return;
  }
  imagePreview.value = entryPath(currentTab(), entry);
  imageRevision.value =
    entry.revision === undefined ? "" + entry.modified : entry.revision;
  previewFit.value = true;
  previewScale.value = 100;
  requestArtwork(imagePreview.value, imageRevision.value, PREVIEW_SIZE, true);
}

export function stepPreview(delta: number): void {
  const tab = currentTab();
  for (let i = tab.focus + delta; i >= 0 && i < tab.entries.length; i += delta) {
    if (entryType(tab.entries[i]) === "Image") {
      clickRow(i, false, false, false);
      previewSelection();
      return;
    }
  }
}
