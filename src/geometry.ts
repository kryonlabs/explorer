import * as core from "./geometry.c";
const state = core.geometryState();
export const initialWindow = state.initialWindow;
export const rememberSize = state.rememberSize;
export const sidebarWidth = state.sidebarWidth;
export const canFrame = state.canFrame;
export const clientFrame = state.clientFrame;
export function trackSize(time: number, closing = false): void {
  core.trackSize(time, closing);
}
export { toggleSize, sidebarMaximum, displayedWidth, saveSidebar, windowControl, loadFrame, toggleFrame } from "./geometry.c";
