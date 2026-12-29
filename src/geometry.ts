import { parseJson, readData, signal, viewport, writeData } from "ziran";

// Read once before the first render. Reapplying the saved size during a
// redraw would interfere with resizing by the window manager.
function initialSize(): {
  width: number;
  height: number;
  maximized?: boolean;
  remember: boolean;
} {
  const parsed = parseJson(readData("explorer", "window-size", "{}"));
  if (parsed.ok && parsed.value && typeof parsed.value === "object") {
    const size = parsed.value as {
      width?: number;
      height?: number;
      remember?: boolean;
      maximized?: boolean;
    };
    if (size.remember === false) return { width: 960, height: 640, remember: false };
    if (
      typeof size.width === "number" &&
      typeof size.height === "number" &&
      validSize(size.width, size.height)
    )
      return {
        width: size.width,
        height: size.height,
        maximized: size.maximized === true,
        remember: true
      };
  }
  return { width: 960, height: 640, remember: true };
}
function validSize(w: number, h: number): boolean {
  return (
    typeof w === "number" &&
    typeof h === "number" &&
    w >= 320 &&
    h >= 240 &&
    w <= 16384 &&
    h <= 16384 &&
    Math.floor(w) === w &&
    Math.floor(h) === h
  );
}
export const initialWindow = initialSize();
export const rememberSize = signal(initialWindow.remember);
let width = initialWindow.width;
let height = initialWindow.height;
let maximized = initialWindow.maximized === true;
let normalWidth = width;
let normalHeight = height;
let pending = false;
let changed = 0;
function persist(): void {
  normalWidth = width;
  normalHeight = height;
  writeData(
    "explorer",
    "window-size",
    JSON.stringify(
      rememberSize.value
        ? { width, height, maximized, remember: true }
        : { remember: false }
    )
  );
  pending = false;
}
export function toggleSize(): void {
  rememberSize.value = !rememberSize.value;
  persist();
}
export function trackSize(time: number, closing = false): void {
  if (!rememberSize.value) return;
  const size = viewport();
  if (size.maximized !== maximized) {
    maximized = size.maximized;
    // A resize can arrive just before the window manager announces maximization.
    if (maximized) {
      width = normalWidth;
      height = normalHeight;
    }
    changed = time;
    pending = true;
  }
  if (
    !maximized &&
    validSize(size.width, size.height) &&
    (size.width !== width || size.height !== height)
  ) {
    width = size.width;
    height = size.height;
    changed = time;
    pending = true;
  }
  if (pending && (closing || time - changed >= 400)) persist();
}

const savedWidth = Number(readData("explorer", "sidebar-width", "170"));
export const sidebarWidth = signal(
  savedWidth >= 112 && savedWidth <= 640 ? Math.floor(savedWidth) : 170
);
export function sidebarMaximum(): number {
  return Math.min(640, Math.floor(viewport().width * 0.45));
}
export function displayedWidth(): number {
  return Math.min(sidebarWidth.value, sidebarMaximum());
}
export function saveSidebar(): void {
  writeData("explorer", "sidebar-width", String(sidebarWidth.value));
}
