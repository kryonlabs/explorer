import * as policy from "./copy-policy.c";
import { signal } from "ziran";
import type { DesktopDevice, DesktopVolume } from "ziran/desktop/desktop";
import { filesystem } from "ziran/namespace/filesystem";
import type { FileTask } from "ziran/namespace/operations";
import { parentPath } from "./model";

export const intermediateModes = policy.intermediateModes();
export const intermediateMode = signal(0);
export function directCopy(server: boolean): boolean {
  return policy.directCopy(intermediateMode.value, server);
}

export const copyModes = policy.copyModes();
export const copyMode = signal(0);
export const mountedDevices = signal<DesktopDevice[]>([]);
export const mountedVolumes = signal<DesktopVolume[]>([]);

export function allowParallelCopy(
  active: FileTask[],
  next: FileTask[]
): boolean {
  return policy.allowParallelCopy(
    copyMode.value,
    active,
    next,
    mountedDevices.value,
    mountedVolumes.value,
    parentPath,
    filesystem
  );
}
