import type { Tab } from "./store";
export function middleOpen(path: string): void;
export function toggleSidePane(tree: boolean): void;
export function paneTabs(index: number): Tab[];
export function paneActive(index: number): number;
export function paneTab(index: number): Tab;
export function restorePanes(
  folders: string[], selected: number, boundary: number, other: number, ratio: number
): void;
export function activatePane(index: number): void;
export function focusFiles(): void;
export function otherPane(): void;
export function requestSplit(): void;
export function confirmClosePane(): void;
export function toggleSplit(): void;
export function closeTabAt(pane: number, index: number): void;
export function closePaneTab(): void;
export function moveTabToOtherPane(): void;
export function tickPanes(time: number): boolean;
export function newWindow(fromSelection: boolean): void;
export function openFolderWindow(path: string): boolean;
export function canDetach(): boolean;
export function detachTab(): void;
export function transferToOtherPane(move: boolean): void;
