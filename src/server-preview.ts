import { previewSignal } from "./server-preview.c";
import { serverEntry as mountedEntry } from "./network-entry.c";
import type { NetworkLocation } from "ziran/desktop/desktop";
import type { Entry } from "./model";

export function serverEntry(item: NetworkLocation): Entry {
  return mountedEntry(item);
}

export {
  previewPending,
  cancelPreview,
  tickPreview,
  serverCount,
  serverThumbnail,
  serverDimensions,
  tickServerItems
} from "./server-preview.c";
export const mountedPreview = previewSignal();
