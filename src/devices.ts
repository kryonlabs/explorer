import { localFilePath, mountedTrail } from "./locations";
import { signal } from "ziran";
import {
  desktopCapabilities,
  desktopDevice,
  desktopDevices,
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
  busy,
  visitMounted,
  mountedParents,
  networkNames,
  NETWORK,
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

export const devices = signal<DesktopDevice[]>([]);
export const volumes = signal<DesktopVolume[]>([]);
export const deviceBusy = signal(false);
export const deviceError = signal("");
export const deviceMenu = signal(0);
let lastRefresh = -10000;
let sourceTab = "";
let sourcePath = "";
let removedPath = "";
let openAfterMount = false;
let cancelled = false;

function within(path: string, root: string): boolean {
  return (
    root !== "" &&
    (path === root ||
      root === "/" ||
      path.indexOf(root.endsWith("/") ? root : root + "/") === 0)
  );
}

export function freeSpace(path: string): string {
  let best = "";
  let free = 0;
  for (let i = 0; i < volumes.value.length; i++) {
    const volume = volumes.value[i];
    if (volume.path.length > best.length && within(path, volume.path)) {
      best = volume.path;
      free = volume.free;
    }
  }
  for (let i = 0; i < devices.value.length; i++) {
    const mounted = devices.value[i].path;
    if (mounted.length > best.length && within(path, mounted)) return "";
  }
  return best === "" ? "" : formatSize(free) + " free";
}

function receive(result: DeviceState | DesktopError): void {
  deviceBusy.value = result.ok && result.pending;
  if (deviceBusy.value) return;
  lastRefresh = -10000;
  if (!result.ok) {
    if (result.error !== "cancelled") error.value = result.message;
    return;
  }
  const tab = currentTab();
  if (within(tab.cwd, removedPath)) goHome();
  if (!cancelled && openAfterMount && result.uri) {
    if (tab.id === sourceTab && tab.cwd === sourcePath)
      visitMounted(result.uri, result.uri);
    else status.value = "Mounted " + result.uri;
  } else if (!cancelled && openAfterMount && result.path !== "") {
    if (tab.id === sourceTab && tab.cwd === sourcePath) navigateTracked(result.path);
    else status.value = "Mounted at " + result.path;
  }
}

function begin(request: DeviceRequest, open: boolean, removed: string): void {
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

export function deviceAction(
  item: DesktopDevice,
  action: "mount" | "eject" | "unmount",
  open: boolean
): void {
  begin(
    { op: action, device: item.id },
    open,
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

export function enterLocation(path: string): void {
  if (toLower(path.slice(0, 5)) === "file:") {
    const local = localFilePath(path);
    if (local) openPath(local);
    else error.value = "Invalid local file address";
    return;
  }
  if (path === "trash:///") {
    showTrash();
    return;
  }
  const scheme = path.indexOf("://");
  if (virtualName(path) || scheme <= 0 || path.indexOf("/") < scheme)
    navigateTracked(path);
  else if (!desktopCapabilities().devices)
    error.value = "Network connections require desktop filesystem access";
  else begin({ op: "connect", uri: path }, true, "");
}

export function tickDevices(time: number): boolean {
  let changed = false;
  if (deviceBusy.value) {
    receive(desktopDevice({ op: "pollDevice" }));
    changed = !deviceBusy.value;
  }
  if (time - lastRefresh < 5000) return changed;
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
    else if (JSON.stringify(result.devices) !== JSON.stringify(devices.value)) {
      devices.value = result.devices;
      deviceMenu.value = 0;
      changed = true;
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
