import { argv } from "ziran/process/command";
import { bulkArguments } from "./startup-host.c";
import {
  native,
  parseJson,
  readData,
  signal,
  viewport,
  writeData,
} from "ziran";

import {
  restoreSize,
  resizeWindow,
  sidebarLimit,
  restoredSidebar,
} from "./window-size.c";

function initialSize(key: string) {
  const parsed = parseJson(readData("explorer", key, "{}"));
  return restoreSize(
    parsed.ok ? parsed.value : null,
    key === "bulk-window-size",
  );
}
const bulkWindow = bulkArguments(argv());
const sizeKey = bulkWindow ? "bulk-window-size" : "window-size";
const normalWindow = initialSize("window-size");
export const initialWindow =
  bulkWindow && normalWindow.remember ? initialSize(sizeKey) : normalWindow;
export const rememberSize = signal(initialWindow.remember);
let state: ReturnType<typeof resizeWindow> = { current: initialWindow, normal: initialWindow };
function persist(): void {
  writeData(
    "explorer",
    sizeKey,
    JSON.stringify(
      rememberSize.value
        ? { ...state.current, remember: true }
        : { remember: false },
    ),
  );
  state = { current: state.current, normal: state.current };
}
export function toggleSize(): void {
  rememberSize.value = !rememberSize.value;
  // The switch is shared. Turning it off clears both stored dimensions.
  if (bulkWindow)
    writeData(
      "explorer",
      "window-size",
      JSON.stringify({ remember: rememberSize.value }),
    );
  else if (!rememberSize.value) writeData("explorer", "bulk-window-size", "{}");
  persist();
}
export function trackSize(time: number, closing = false): void {
  if (!rememberSize.value) return;
  state = resizeWindow(state, viewport(), time, closing);
  if (state.save) persist();
}

export const sidebarWidth = signal(
  restoredSidebar(Number(readData("explorer", "sidebar-width", "170"))),
);
export function sidebarMaximum(): number {
  return sidebarLimit(viewport().width);
}
export function displayedWidth(): number {
  return Math.min(sidebarWidth.value, sidebarMaximum());
}
export function saveSidebar(): void {
  writeData("explorer", "sidebar-width", String(sidebarWidth.value));
}

export const canFrame = signal(false);
export const clientFrame = signal(false);
export function windowControl(action: string): boolean {
  return (native("window.control") as (action: string) => boolean)(action);
}
export function loadFrame(): void {
  canFrame.value = windowControl("available");
  if (canFrame.value && Number(readData("explorer", "client-frame", "0")) === 1)
    clientFrame.value = windowControl("clientFrame");
}
export function toggleFrame(): void {
  if (
    !canFrame.value ||
    !windowControl(clientFrame.value ? "systemFrame" : "clientFrame")
  )
    return;
  clientFrame.value = !clientFrame.value;
  writeData("explorer", "client-frame", clientFrame.value ? "1" : "0");
}
