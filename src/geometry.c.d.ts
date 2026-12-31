import type { restoreSize } from "./window-size.c";
type Geometry = {
  initialWindow: ReturnType<typeof restoreSize>;
  rememberSize: { value: boolean };
  sidebarWidth: { value: number };
  canFrame: { value: boolean };
  clientFrame: { value: boolean };
};
export function geometryState(): Geometry;
export function geometryValue<K extends keyof Geometry>(key: K): Geometry[K];
export function toggleSize(): void;
export function trackSize(time: number, closing: boolean): void;
export function sidebarMaximum(): number;
export function displayedWidth(): number;
export function saveSidebar(): void;
export function windowControl(action: string): boolean;
export function loadFrame(): void;
export function toggleFrame(): void;
