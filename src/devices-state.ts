import { mountedDevices, mountedVolumes } from "./copy-policy";
import { signal } from "ziran";

export const devices = mountedDevices;
export const volumes = mountedVolumes;
export const deviceBusy = signal(false);
export const deviceError = signal("");
export const deviceMenu = signal(0);
export const hiddenDevices = signal<string[]>([]);
export const automount = signal(false);
export const volumeManager = signal(false);
