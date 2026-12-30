type Size = {
  width: number;
  height: number;
  maximized: boolean;
  remember: boolean;
};
type WindowState = {
  current: Size;
  normal: Size;
  pending?: boolean;
  changed?: number;
  save?: boolean;
};
export function restoreSize(saved: unknown, bulk: boolean): Size;
export function resizeWindow(
  state: WindowState,
  viewport: { width: number; height: number; maximized?: boolean },
  time: number,
  closing: boolean,
): WindowState;
export function restoredSidebar(width: number): number;
export function sidebarLimit(width: number): number;
