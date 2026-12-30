import type { Dialog } from "./store";
import type { FileTask } from "ziran/namespace/operations";
type ServerReplay = (undoing: boolean) => boolean;
export function bindStore(bindings: unknown): void;
export function tickOperations(): boolean;
export function startOperation(tasks: FileTask[], label: string, reveal: boolean): void;
export function makeDialog(kind: string): Dialog;
export function openInfo(title: string, lines: string[]): void;
export function openDialog(next: Dialog): void;
export function closeDialog(): void;
export function showOperations(): void;
export function recordOperation(record: string): void;
export function setUndoLimit(limit: number): void;
export function recordServerHistory(
  direction: "" | "undo" | "redo",
  item?: { action: string; count: number; server: ServerReplay; downloads: string[] }
): void;
export function undo(): void;
export function redo(): void;
export function cancelSecond(): void;
export function pauseSecond(): void;
export function cancelOperation(): void;
export function togglePause(): void;
export function quitWindow(): void;
export function removeQueued(index: number): void;
export function confirmDelete(names: string[]): void;
export function confirmRemoval(tasks: FileTask[], title: string): void;
export function prepareTransfer(tasks: FileTask[], move: boolean): void;
