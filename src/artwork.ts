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
  seen: number;
};
const cache = signal<Record<string, Artwork>>({});
let items: Artwork[] = [];
let frame = 0;
const RETAINED_ICONS = 96;
const MAX_ARTWORK = 4096;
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
  return cache.value[artworkKey(path, revision, size, thumbnail)];
}

// A wide grid can show more than 96 files at once. Reserve a handle for the
// open preview and apply the retention limit only to items outside the view.
export function requestArtwork(
  path: string,
  revision: string,
  size: number,
  thumbnail: boolean
): void {
  const key = artworkKey(path, revision, size, thumbnail);
  const existing = cache.value[key];
  if (existing !== undefined) {
    existing.seen = frame;
    return;
  }
  if (items.length >= MAX_ARTWORK - (size === PREVIEW_SIZE ? 0 : 1)) {
    return;
  }
  const item: Artwork = {
    key,
    path,
    size,
    thumbnail,
    error: "",
    ready: false,
    seen: frame
  };
  items.push(item);
  cache.value[key] = item;
}

function releaseUnused(): void {
  if (items.length <= RETAINED_ICONS) {
    return;
  }
  let first = 0;
  while (first < items.length && items[first].seen >= frame - 1) {
    first++;
  }
  if (first === items.length) {
    return;
  }
  const kept: Artwork[] = [];
  const index: Record<string, Artwork> = {};
  let excess = items.length - RETAINED_ICONS;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (excess > 0 && item.seen < frame - 1) {
      if (item.image !== undefined) {
        desktopRequest({ op: "release", image: item.image });
      }
      excess--;
    } else {
      kept.push(item);
      index[item.key] = item;
    }
  }
  items = kept;
  cache.value = index;
}

export function tickArtwork(): boolean {
  if (imagePreview.value !== "") {
    requestArtwork(imagePreview.value, imageRevision.value, PREVIEW_SIZE, true);
  }
  releaseUnused();
  const visible = frame++;
  let pending = false;
  for (let i = 0; i < items.length; i++) {
    if (!items[i].ready && items[i].seen === visible) {
      pending = true;
      break;
    }
  }
  if (!pending) {
    return false;
  }
  const caps = desktopCapabilities();
  // Bound UI work by time too. Cheap theme icons share a frame while slow
  // thumbnail decodes yield promptly to navigation and scrolling.
  const start = Date.now();
  const limit = 64;
  let budget = limit;
  for (let i = 0; i < items.length && budget > 0; i++) {
    const item = items[i];
    if (item.ready || item.seen !== visible) {
      continue;
    }
    if (budget < limit && Date.now() - start >= (item.thumbnail ? 5 : 10)) {
      break;
    }
    item.ready = true;
    budget--;
    if ((item.thumbnail && !caps.thumbnails) || (!item.thumbnail && !caps.icons)) {
      item.error = "Artwork unavailable on this host";
      continue;
    }
    const reply = desktopArtwork({
      op: item.thumbnail ? "thumbnail" : "icon",
      path: item.path,
      size: item.size
    });
    if (reply.ok) {
      item.image = reply.image;
    } else {
      item.error = reply.message;
    }
  }
  return true;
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
      clickRow(i, false, false);
      previewSelection();
      return;
    }
  }
}
