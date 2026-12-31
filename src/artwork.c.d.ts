import type { ImageHandle } from "ziran";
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
export function initializeArtwork(): {
  imagePreview: { value: string };
  imageRevision: { value: string };
  previewScale: { value: number };
  previewFit: { value: boolean };
  changeWindowIcon: { value: boolean };
  previewSize: number;
};
export function artworkKey(
  path: string,
  revision: string,
  size: number,
  thumbnail: boolean,
): string;
export function artwork(
  path: string,
  revision: string,
  size: number,
  thumbnail: boolean,
): Artwork | undefined;
export function requestArtwork(
  path: string,
  revision: string,
  size: number,
  thumbnail: boolean,
): void;
export function tickArtwork(): boolean;
export function previewSelection(): void;
export function stepPreview(delta: number): void;
export function imageDimensions(): string;
export function windowIcon(): ImageHandle | undefined;
export function locationIcon(): string;
export function sidebarImage(
  name: string,
  size?: number,
): ImageHandle | undefined;
