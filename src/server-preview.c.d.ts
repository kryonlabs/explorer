import type { ImageHandle } from "ziran";
import type { NetworkLocation } from "ziran/desktop/desktop";

type Preview = {
  uri: string;
  image?: ImageHandle;
  dimensions?: string;
  text?: string;
  error?: string;
};
export function previewSignal(): { value: Preview };
export function previewPending(): boolean;
export function cancelPreview(): void;
export function tickPreview(
  item: NetworkLocation | undefined,
  explicit: boolean,
  available: boolean
): boolean;
export function serverCount(item: NetworkLocation): string;
export function serverThumbnail(item: NetworkLocation): ImageHandle | undefined;
export function serverDimensions(item: NetworkLocation): string;
export function tickServerItems(visible: NetworkLocation[], available: boolean): boolean;
