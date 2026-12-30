import type { NetworkLocation } from "ziran/desktop/desktop";
import type { PointerEvent } from "ziran";
type Drop = {
  save?: string;
  selection?: NetworkLocation[];
  x: number;
  y: number;
  paths: string[];
  serverFolders?: boolean;
  action: "copy" | "cut" | "link";
};

export function beginDrag(pane: number, index: number, event: PointerEvent): void;
export function endDrag(): boolean;
export function moveDrag(event: PointerEvent): boolean;
export function tickDrops(): boolean;
export function routeDrop(drop: Drop): boolean;
