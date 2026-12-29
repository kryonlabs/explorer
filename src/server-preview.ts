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
  return reading;
}
export function cancelPreview(): void {
  if (reading) desktopNetwork({ op: "cancelNetwork" });
  reading = false;
  const image = mountedPreview.value.image;
  if (image !== undefined) desktopRequest({ op: "release", image });
  if (selected) mountedPreview.value = { uri: "" };
  selected = undefined;
}
export function serverEntry(item: NetworkLocation): Entry {
  return {
    name: item.name,
    kind: item.file ? "file" : "dir",
    size: item.size || 0,
    accessed: item.accessed,
    created: item.created,
    changed: item.changed,
    modified: item.modified
  };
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
    cancelPreview();
    return changed;
  }
  if (item !== selected || revision !== networkRevision.value || operation !== op)
    cancelPreview();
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
      dimensions:
        response.sourceWidth && response.sourceHeight
          ? response.sourceWidth + " × " + response.sourceHeight + " px"
          : ""
    };
  return true;
}
