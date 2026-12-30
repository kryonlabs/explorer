import { placeIcon } from "./places";
import { signal } from "ziran";
import type { ImageHandle } from "ziran";
import {
  inspectLauncher,
  desktopArtwork,
  desktopCapabilities,
  desktopRequest
} from "ziran/desktop/desktop";
import {
  currentTab,
  COMPUTER,
  NETWORK,
  RECENT,
  mountedParents,
  isTrash,
  iconSize,
  selectionCount,
  entryPath,
  previewFocused,
  selectedEntry,
  clickRow
} from "./store";
import { canReadImage, entryType, showThumbnail } from "./model";

type Artwork = {
  key: string;
  path: string;
  size: number;
  thumbnail: boolean;
  image?: ImageHandle;
  dimensions?: string;
  launcherName?: string;
  error: string;
  ready: boolean;
  seen: number;
};
const cache = signal<Record<string, Artwork>>({});
let items: Artwork[] = [];
let frame = 0;
// The desktop service supplies source dimensions with scaled artwork. When
// only dimensions are requested, release the smallest possible image at once.
const DIMENSIONS_ONLY = 1;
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
    size: Math.min(size, PREVIEW_SIZE),
    thumbnail,
    error: "",
    ready: false,
    seen: frame
  };
  items.push(item);
  cache.value[key] = item;
}

function releaseUnused(): void {
  // Large thumbnails are expensive even when the cache contains few items.
  let first = 0;
  while (first < items.length) {
    const item = items[first];
    if (item.seen < frame - 1 && (items.length > RETAINED_ICONS || item.size > 128))
      break;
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
    if ((excess > 0 || item.size > 128) && item.seen < frame - 1) {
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
    let theme = item.thumbnail
      ? ""
      : item.path.startsWith("theme:")
        ? item.path.slice(6)
        : placeIcon(item.path);
    if (!theme && !item.thumbnail && caps.launchers && item.path.endsWith(".desktop")) {
      const launcher = inspectLauncher({ op: "inspectLauncher", path: item.path });
      if (launcher.ok && launcher.name) {
        item.launcherName = launcher.name;
        theme = launcher.icon || "";
      }
    }
    let reply = theme
      ? desktopArtwork({ op: "themeIcon", name: theme, size: item.size })
      : desktopArtwork({
          op: item.thumbnail ? "thumbnail" : "icon",
          path: item.path,
          size: item.size
        });
    if (!reply.ok && item.launcherName && theme)
      reply = desktopArtwork({ op: "icon", path: item.path, size: item.size });
    if (reply.ok) {
      if (item.thumbnail && item.size === DIMENSIONS_ONLY)
        desktopRequest({ op: "release", image: reply.image });
      else item.image = reply.image;
      if (reply.sourceWidth && reply.sourceHeight)
        item.dimensions = reply.sourceWidth + " × " + reply.sourceHeight;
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

let lastSelection: boolean[] = [];
let single = false;
export function imageDimensions(): string {
  const tab = currentTab();
  if (lastSelection !== tab.selected) {
    lastSelection = tab.selected;
    single = selectionCount(tab.selected) === 1;
  }
  if (!single) return "";
  const entry = selectedEntry();
  if (!entry || entry.link || !canReadImage(entry)) return "";
  const revision = entry.revision === undefined ? "" + entry.modified : entry.revision;
  const path = entryPath(tab, entry);
  const preview = artwork(path, revision, PREVIEW_SIZE, true);
  if (preview?.dimensions) return " · " + preview.dimensions;
  const size = showThumbnail(entry) ? iconSize(tab) : DIMENSIONS_ONLY;
  requestArtwork(path, revision, size, true);
  const picture = artwork(path, revision, size, true);
  return picture?.dimensions ? " · " + picture.dimensions : "";
}

export const changeWindowIcon = signal(true);
export function windowIcon(): ImageHandle | undefined {
  if (!changeWindowIcon.value) return undefined;
  return sidebarImage(locationIcon(), 64);
}

export function locationIcon(): string {
  const path = currentTab().cwd;
  return isTrash()
    ? "user-trash"
    : path === COMPUTER
      ? "computer"
      : path === RECENT
        ? "document-open-recent"
        : path === NETWORK
          ? "network-workgroup"
          : mountedParents[path]
            ? "folder-remote"
            : placeIcon(path) || (path === "/" ? "drive-harddisk" : "folder");
}

export function sidebarImage(name: string, size = 20): ImageHandle | undefined {
  const key = "theme:" + name;
  requestArtwork(key, "", size, false);
  return artwork(key, "", size, false)?.image;
}
