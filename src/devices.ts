import { mountedDevices, mountedVolumes } from "./copy-policy";
import { localFilePath, mountedTrail, serverAddress } from "./locations";
import { signal } from "ziran";
import {
  desktopCapabilities,
  desktopDevice,
  desktopDevices,
  desktopRequest,
  desktopVolumes
} from "ziran/desktop/desktop";
import type {
  DesktopDevice,
  DesktopVolume,
  DeviceRequest,
  DeviceState,
  DesktopError
} from "ziran/desktop/desktop";
import {
  linkedAddress,
  busy,
  openFolderTab,
  resolveTrash,
  launchFolderWindow,
  mountedParents,
  networkNames,
  NETWORK,
  COMPUTER,
  virtualName,
  openPath,
  showTrash,
  currentTab,
  editLocation,
  error,
  goHome,
  locationText,
  navigateTracked,
  status
} from "./store";
import { formatSize, toLower } from "./model";

export const devices = mountedDevices;
export const volumes = mountedVolumes;
export const deviceBusy = signal(false);
export const deviceError = signal("");
export const deviceMenu = signal(0);
export const hiddenDevices = signal<string[]>([]);
export function deviceKey(item: DesktopDevice): string {
  if (item.uuid) return "uuid:" + item.uuid;
  if (item.path) return item.path;
  if (item.uri && serverAddress(item.uri)) return item.uri;
  return "session:" + item.id;
}
export function deviceVisible(key: string): boolean {
  return hiddenDevices.value.indexOf(key) < 0;
}
export function toggleDevice(key: string): void {
  deviceMenu.value = 0;
  hiddenDevices.value = deviceVisible(key)
    ? [...hiddenDevices.value, key]
    : hiddenDevices.value.filter((item) => item !== key);
}
export function savedDeviceKeys(keys: string[]): string[] {
  return keys.filter(
    (key) =>
      typeof key === "string" &&
      (key.startsWith("/") ||
        key.startsWith("uuid:") ||
        key === COMPUTER ||
        key === NETWORK ||
        serverAddress(key))
  );
}
export function deviceChoices(): { id: string; label: string }[] {
  const choices = [
    { id: "/", label: "File System" },
    { id: COMPUTER, label: "Computer" }
  ];
  if (desktopCapabilities().network)
    choices.push({ id: NETWORK, label: "Browse Network" });
  for (const item of devices.value)
    choices.push({ id: deviceKey(item), label: item.name });
  for (const volume of volumes.value) {
    if (volume.path !== "/" && !devices.value.some((item) => item.path === volume.path))
      choices.push({ id: volume.path, label: volume.name });
  }
  return choices.map((item) => ({
    id: item.id,
    label: (deviceVisible(item.id) ? "✓ " : "") + item.label
  }));
}
export const automount = signal(false);
// Xfce's volume manager mounts drives itself, so only one of the two runs.
export const volumeManager = signal(false);
let managerFailed = false;
let lastManagerPoll = -1000;
export function toggleAutomount(): void {
  automount.value = !automount.value;
  if (automount.value) volumeManager.value = false;
}
export function toggleVolumeManager(): void {
  volumeManager.value = !volumeManager.value;
  managerFailed = false;
  if (volumeManager.value) automount.value = false;
}
export function configureVolumeManager(): void {
  const result = desktopRequest({
    op: "action",
    path: "/",
    argv: ["thunar-volman-settings"],
    startupName: "Removable Drives and Media"
  });
  if (!result.ok) error.value = "Cannot open the volume manager: " + result.message;
}
function runVolumeManager(time: number): boolean {
  if (!volumeManager.value || !managerActive || managerFailed) return false;
  if (time - lastManagerPoll < 1000) return false;
  lastManagerPoll = time;
  const result = desktopRequest({ op: "pollVolumeManager" });
  if (result.ok) return false;
  // Report the problem once instead of for every new device.
  managerFailed = true;
  error.value = result.message;
  return true;
}
let managerActive = false;
let haveSnapshot = false;
let pendingVolumes: number[] = [];
export function setManagerActive(active: boolean): void {
  managerActive = active;
  if (!active) pendingVolumes = [];
}
function checkNewVolumes(items: DesktopDevice[]): void {
  if (!automount.value || !managerActive) pendingVolumes = [];
  else if (haveSnapshot) {
    for (const item of items) {
      const id = item.volumeId;
      if (
        id &&
        item.shouldAutomount &&
        !devices.value.some((old) => old.volumeId === id)
      )
        pendingVolumes.push(id);
    }
  }
  haveSnapshot = true;
  if (deviceBusy.value) return;
  while (pendingVolumes.length) {
    const id = pendingVolumes.shift();
    for (const item of items) {
      if (
        item.volumeId === id &&
        item.shouldAutomount &&
        item.canMount &&
        !item.mounted
      ) {
        begin({ op: "mount", device: item.id }, "none", "");
        return;
      }
    }
  }
}
let lastRefresh = -10000;
// A drive can leave the list a moment after its action finishes.
let settling = 0;
let sourceTab = "";
let sourcePath = "";
let removedPath = "";
export type Destination = "current" | "tab" | "window";
let openAfterMount: Destination | "none" = "none";

function visit(path: string, destination: Destination): void {
  if (destination === "current") navigateTracked(path);
  else if (destination === "tab") openFolderTab(path);
  else {
    const result = launchFolderWindow(path);
    if (!result.ok) error.value = result.message;
  }
}
function mounted(uri: string, name: string, destination: Destination): void {
  networkNames[uri] = name;
  mountedParents[uri] = NETWORK;
  visit(uri, destination);
}
export function openDevice(item: DesktopDevice, destination: Destination): void {
  deviceMenu.value = 0;
  if (item.path) visit(item.path, destination);
  else if (item.uri) mounted(item.uri, item.name, destination);
  else begin({ op: "mount", device: item.id }, destination, "");
}
let cancelled = false;
let connection: { opened: string } | undefined;

function within(path: string, root: string): boolean {
  return (
    root !== "" &&
    (path === root ||
      root === "/" ||
      path.indexOf(root.endsWith("/") ? root : root + "/") === 0)
  );
}

// The mounted volume holding a local folder, when its size is known.
export function volumeAt(path: string): DesktopVolume | undefined {
  if (!path.startsWith("/")) return undefined;
  let best: DesktopVolume | undefined;
  for (const volume of volumes.value)
    if ((!best || volume.path.length > best.path.length) && within(path, volume.path))
      best = volume;
  if (!best) return undefined;
  for (const item of devices.value)
    if (item.path.length > best.path.length && within(path, item.path)) return undefined;
  return best;
}
export function freeSpace(path: string, server?: { free: number }): string {
  const volume = server || volumeAt(path);
  return volume ? formatSize(volume.free) + " free" : "";
}

function receive(result: DeviceState | DesktopError): void {
  deviceBusy.value = result.ok && result.pending;
  if (deviceBusy.value) return;
  const target = connection;
  connection = undefined;
  lastRefresh = -10000;
  settling = 4;
  if (!result.ok) {
    if (result.error !== "cancelled") error.value = result.message;
    return;
  }
  const tab = currentTab();
  if (within(tab.cwd, removedPath)) goHome();
  if (cancelled || openAfterMount === "none") return;
  if (tab.id !== sourceTab || tab.cwd !== sourcePath) {
    status.value = "Mounted " + (result.uri || result.path);
  } else {
    if (target) target.opened = result.uri || result.path;
    if (result.uri) mounted(result.uri, result.uri, openAfterMount);
    else if (result.path) visit(result.path, openAfterMount);
  }
}

function begin(
  request: DeviceRequest,
  open: Destination | "none",
  removed: string
): void {
  deviceMenu.value = 0;
  if (deviceBusy.value) {
    error.value = "Finish or cancel the current device operation first";
    return;
  }
  if (busy.value && (request.op === "eject" || request.op === "unmount")) {
    error.value = "Wait for file transfers to finish before removing a device";
    return;
  }
  error.value = "";
  sourceTab = currentTab().id;
  sourcePath = currentTab().cwd;
  removedPath = removed;
  openAfterMount = open;
  cancelled = false;
  receive(desktopDevice(request));
}

export function ejectLabel(item: DesktopDevice): string {
  if (item.stop === "remove") return "Safely Remove";
  if (item.stop === "disconnect") return "Disconnect";
  if (item.stop === "stop") return "Stop";
  if (item.stop === "lock") return "Lock";
  return "Eject";
}

export function deviceAction(
  item: DesktopDevice,
  action: "mount" | "eject" | "unmount"
): void {
  begin(
    { op: action, device: item.id },
    "none",
    action === "mount" ? "" : item.path || item.uri || ""
  );
}

export function cancelDevice(): void {
  if (!deviceBusy.value) return;
  cancelled = true;
  receive(desktopDevice({ op: "cancelDevice" }));
}

export function connectServer(): void {
  editLocation();
  locationText.value = "sftp://";
}

export function enterLocation(
  path: string,
  destination: Destination = "current",
  target?: { opened: string }
): void {
  if (toLower(path.slice(0, 5)) === "file:") {
    const local = localFilePath(path);
    if (local && destination !== "current") visit(local, destination);
    else if (local) openPath(local);
    else error.value = "Invalid local file address";
    return;
  }
  if (path === "trash:///") {
    if (destination === "current") showTrash();
    else {
      const target = resolveTrash();
      if (target) visit(target, destination);
    }
    return;
  }
  const scheme = path.indexOf("://");
  if (virtualName(path) || scheme <= 0 || path.indexOf("/") < scheme) {
    if (target) target.opened = path;
    visit(path, destination);
  } else if (!desktopCapabilities().devices)
    error.value = "Network connections require desktop filesystem access";
  else if (destination === "window") visit(path, destination);
  else {
    if (!deviceBusy.value) connection = target;
    begin({ op: "connect", uri: path }, destination, "");
  }
}

export function tickDevices(time: number): boolean {
  let changed = false;
  if (linkedAddress.value) {
    const address = linkedAddress.value;
    linkedAddress.value = "";
    enterLocation(address);
    changed = true;
  }
  if (deviceBusy.value) {
    receive(desktopDevice({ op: "pollDevice" }));
    changed = !deviceBusy.value;
  }
  if (runVolumeManager(time)) changed = true;
  if (time - lastRefresh < (settling ? 500 : 5000)) return changed;
  if (settling) settling--;
  lastRefresh = time;
  const caps = desktopCapabilities();
  let failure = "";
  if (caps.volumes) {
    const result = desktopVolumes({ op: "volumes" });
    if (!result.ok) failure = result.message;
    else if (JSON.stringify(result.volumes) !== JSON.stringify(volumes.value)) {
      volumes.value = result.volumes;
      changed = true;
    }
  }
  if (caps.devices) {
    const result = desktopDevices({ op: "devices" });
    if (!result.ok) failure = result.message;
    else {
      checkNewVolumes(result.devices);
      if (JSON.stringify(result.devices) !== JSON.stringify(devices.value)) {
        devices.value = result.devices;
        deviceMenu.value = 0;
        changed = true;
      }
    }
  }
  const cwd = currentTab().cwd;
  if (mountedParents[cwd] && networkNames[cwd] === cwd) {
    let parent = NETWORK;
    for (const step of mountedTrail(cwd, devices.value)) {
      mountedParents[step.uri] = parent;
      networkNames[step.uri] = step.name;
      parent = step.uri;
      changed = true;
    }
  }
  if (failure !== deviceError.value) {
    deviceError.value = failure;
    changed = true;
  }
  return changed;
}
