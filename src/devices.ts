import * as core from "./devices.c";
export type Destination = "current" | "tab" | "window";
export * from "./devices-state";

export const deviceKey = core.deviceKey;
export const deviceVisible = core.deviceVisible;
export const toggleDevice = core.toggleDevice;
export const savedDeviceKeys = core.savedDeviceKeys;
export const deviceChoices = core.deviceChoices;
export const toggleAutomount = core.toggleAutomount;
export const toggleVolumeManager = core.toggleVolumeManager;
export const configureVolumeManager = core.configureVolumeManager;
export const setManagerActive = core.setManagerActive;
export const openDevice = core.openDevice;
export const volumeAt = core.volumeAt;
export const ejectLabel = core.ejectLabel;
export const deviceAction = core.deviceAction;
export const cancelDevice = core.cancelDevice;
export const connectServer = core.connectServer;
export const tickDevices = core.tickDevices;

export function freeSpace(path: string, server?: { free: number }): string {
  return core.freeSpace(path, server);
}
export function enterLocation(
  path: string,
  destination: Destination = "current",
  target?: { opened: string }
): void {
  core.enterLocation(path, destination, target);
}
