import { signal } from "ziran";
import type { ImageHandle } from "ziran";
import { desktopNetwork, desktopRequest } from "ziran/desktop/desktop";
import type { NetworkLocation } from "ziran/desktop/desktop";
import { entryType, isTextEntry, showThumbnail } from "./model";
import type { Entry } from "./model";
import { networkRevision } from "./store";

type Preview = {
  uri: string;
  image?: ImageHandle;
  dimensions?: string;
  text?: string;
  error?: string;
};
export const mountedPreview = signal<Preview>({ uri: "" });
let selected: NetworkLocation | undefined;
let revision = -1;
let reading = false;
let operation = "";
export function previewPending(): boolean {
  return reading || !!fetching;
}
export function cancelPreview(): void {
  if (reading || fetching) desktopNetwork({ op: "cancelNetwork" });
  fetching = undefined;
  reading = false;
  const image = mountedPreview.value.image;
  if (image !== undefined) desktopRequest({ op: "release", image });
  if (selected) mountedPreview.value = { uri: "" };
  selected = undefined;
}
export function serverEntry(item: NetworkLocation): Entry {
  return {
    name: item.name,
    revision: item.revision,
    mode: item.mode,
    uid: item.uid,
    gid: item.gid,
    kind: item.link ? "other" : item.file ? "file" : "dir",
    link: item.link,
    size: item.size || 0,
    allocatedSize: item.allocatedSize,
    accessed: item.accessed,
    created: item.created,
    changed: item.changed,
    modified: item.modified
  };
}
function imageSize(width?: number, height?: number): string {
  return width && height ? width + " × " + height + " px" : "";
}
// The desktop provider has one network worker. A preview yields to explicit
// operations and never publishes a result for a previous selection.
export function tickPreview(
  item: NetworkLocation | undefined,
  explicit: boolean,
  available: boolean
): boolean {
  const entry = item && item.file ? serverEntry(item) : undefined;
  const op =
    entry && entryType(entry) === "Image" && (explicit || showThumbnail(entry))
      ? "previewImage"
      : entry && (explicit || isTextEntry(entry))
        ? "previewText"
        : "";
  if (!op || !item) {
    const changed = !!selected;
    if (selected) cancelPreview();
    return changed;
  }
  if (item !== selected || revision !== networkRevision.value || operation !== op) {
    if (fetching) {
      cancelPreview();
      return true;
    }
    cancelPreview();
  }
  if ((!available && !reading) || (selected && !reading)) return false;
  selected = item;
  operation = op;
  revision = networkRevision.value;
  const uri = item.uri;
  if (entry && entry.size > (op === "previewImage" ? 33554432 : 65536)) {
    mountedPreview.value = { uri, error: "File exceeds the preview size limit" };
    return true;
  }
  const response = reading
    ? desktopNetwork({ op: "pollNetwork" })
    : op === "previewText"
      ? desktopNetwork({ op: "previewText", uri })
      : desktopNetwork({ op: "previewImage", uri });
  reading = response.ok && response.pending;
  if (reading) return false;
  if (!response.ok) mountedPreview.value = { uri, error: response.message };
  else
    mountedPreview.value = {
      uri,
      text: response.text,
      image: response.image,
      dimensions: imageSize(response.sourceWidth, response.sourceHeight)
    };
  return true;
}

// The provider bounds each decoded image to 512x512. Keep only visible
// images and folder counts. Remember failures until they leave the viewport or refresh.
type Tile = {
  item: NetworkLocation;
  image?: ImageHandle;
  count?: number;
  dimensions?: string;
};
let total = 0;
export function serverCount(item: NetworkLocation): string {
  for (const tile of tiles.value)
    if (tile.item === item && tile.count !== undefined)
      return tile.count + (tile.count === 1 ? " item" : " items");
  return "";
}
const tiles = signal<Tile[]>([]);
let fetching: NetworkLocation | undefined;
let tileRevision = -1;
export function serverThumbnail(item: NetworkLocation): ImageHandle | undefined {
  for (const tile of tiles.value) if (tile.item === item) return tile.image;
  return undefined;
}
export function serverDimensions(item: NetworkLocation): string {
  if (
    selected === item &&
    revision === networkRevision.value &&
    mountedPreview.value.dimensions
  )
    return mountedPreview.value.dimensions;
  if (tileRevision === networkRevision.value)
    for (const tile of tiles.value)
      if (tile.item === item) return tile.dimensions || "";
  return "";
}
export function tickServerItems(
  visible: NetworkLocation[],
  available: boolean
): boolean {
  const fresh = tileRevision === networkRevision.value;
  tileRevision = networkRevision.value;
  if (fetching && (!fresh || visible.indexOf(fetching) < 0)) {
    desktopNetwork({ op: "cancelNetwork" });
    fetching = undefined;
    available = false;
  }
  if (!tiles.value.length && !visible.length) return false;
  const kept: Tile[] = [];
  for (const tile of tiles.value) {
    if (fresh && visible.indexOf(tile.item) >= 0) kept.push(tile);
    else if (tile.image !== undefined)
      desktopRequest({ op: "release", image: tile.image });
  }
  if (!reading && (fetching || available)) {
    const next =
      fetching || visible.find((item) => !kept.some((tile) => tile.item === item));
    if (next) {
      if (!fetching) total = 0;
      const response = fetching
        ? desktopNetwork({ op: "pollNetwork" })
        : next.file
          ? desktopNetwork({ op: "previewImage", uri: next.uri })
          : desktopNetwork({ op: "browseMounted", uri: next.uri, pageSize: 512 });
      if (response.ok && !next.file) total += response.locations?.length || 0;
      if (response.ok && response.pending) fetching = next;
      else {
        fetching = undefined;
        tiles.value = [
          ...kept,
          {
            item: next,
            count: response.ok && !next.file ? total : undefined,
            image: response.ok ? response.image : undefined,
            dimensions: response.ok
              ? imageSize(response.sourceWidth, response.sourceHeight)
              : ""
          }
        ];
        return true;
      }
    }
  }
  if (kept.length === tiles.value.length) return false;
  tiles.value = kept;
  return true;
}
