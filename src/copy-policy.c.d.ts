import type { DesktopDevice, DesktopVolume } from "ziran/desktop/desktop";
import type { filesystem } from "ziran/namespace/filesystem";
import type { FileTask } from "ziran/namespace/operations";
export function intermediateModes(): string[];
export function copyModes(): string[];
export function directCopy(mode: number, server: boolean): boolean;
export function allowParallelCopy(
  mode: number, active: FileTask[], next: FileTask[], devices: DesktopDevice[],
  volumes: DesktopVolume[], parent: (path: string) => string, stat: typeof filesystem
): boolean;
