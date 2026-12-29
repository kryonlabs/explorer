import { signal } from "ziran";
import type { DesktopDevice, DesktopVolume } from "ziran/desktop/desktop";
import { filesystem } from "ziran/namespace/filesystem";
import type { FileTask } from "ziran/namespace/operations";
import { parentPath } from "./model";

export const intermediateModes = [
  "Always",
  "Server transfers only",
  "Never for new files"
];
export const intermediateMode = signal(0);
export function directCopy(server: boolean): boolean {
  return intermediateMode.value === 2 || (intermediateMode.value === 1 && !server);
}

export const copyModes = [
  "One at a time",
  "Independent copies",
  "Local files only",
  "Same local filesystem",
  "Idle local filesystems"
];
export const copyMode = signal(0);
export const mountedDevices = signal<DesktopDevice[]>([]);
export const mountedVolumes = signal<DesktopVolume[]>([]);

function local(path: string): boolean {
  for (const volume of mountedVolumes.value)
    if (
      volume.removable &&
      (path === volume.path || path.startsWith(volume.path + "/"))
    )
      return false;
  for (const device of mountedDevices.value)
    if (
      device.path &&
      (device.canEject || device.uri) &&
      (path === device.path || path.startsWith(device.path + "/"))
    )
      return false;
  return true;
}
// Compare the destination directory since the new item doesn't exist yet.
// Limit synchronous metadata reads when deciding whether to queue a batch.
function filesystems(tasks: FileTask[]): string[] {
  const ids: string[] = [];
  const seen: Record<string, boolean> = {};
  let reads = 0;
  for (const task of tasks) {
    if (!task.destination) return [];
    for (const path of [task.path, parentPath(task.destination)]) {
      if (seen[path]) continue;
      seen[path] = true;
      if (!local(path) || ++reads > 128) return [];
      const stat = filesystem({ action: "stat", path });
      if (!stat.ok || !stat.entry?.device) return [];
      const id = stat.entry.device;
      if (ids.indexOf(id) < 0) ids.push(id);
    }
  }
  return ids;
}
export function allowParallelCopy(active: FileTask[], next: FileTask[]): boolean {
  if (copyMode.value === 0) return false;
  if (copyMode.value === 1) return true;
  const first = filesystems(active),
    second = filesystems(next);
  if (!first.length || !second.length) return false;
  if (copyMode.value === 2) return true;
  if (copyMode.value === 3)
    return first.length === 1 && second.length === 1 && first[0] === second[0];
  return !second.some((id) => first.indexOf(id) >= 0);
}
