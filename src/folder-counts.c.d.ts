import type { Tab } from "./store";
export function initializeFolderCounts(): void;
export function clearCounts(pane: number): void;
export function folderLabel(
  pane: number,
  path: string,
  revision: string,
): string;
export function tickCounts(
  pane: number,
  tab: Tab,
  first: number,
  end: number,
  local?: boolean,
  server?: boolean,
): boolean;
