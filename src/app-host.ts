import { bounds, focus, viewport } from "ziran";
export function screen() { return viewport(); }
export function paneBounds() { return bounds("explorer-panes"); }
export function focusView(id: string) { focus(id); }
export function now() { return Date.now(); }
