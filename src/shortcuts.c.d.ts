import type { KeyEvent } from "ziran";
import type { Bindings } from "./bindings";
type Rows = string[][];
type Actions = { shortcut?: string }[];
export function keyCombination(value: string): boolean;
export function assigned(map: Bindings, id: string): string;
export function bookmarkCommand(path: string): string;
export function copyBindings(map: Bindings, omit: string): Bindings;
export function persistedBindings(map: Bindings): Bindings;
export function commandList(
  defaults: Rows,
  sort: { mode: string; label: string }[],
  status: string[]
): Rows;
export function appendBookmarks(commands: Rows, paths: string[], labels: string[]): Rows;
export function displayBinding(value: string): string;
export function bindingLabel(label: string, value: string): string;
export function ownerOf(rows: Rows, map: Bindings, value: string): string;
export function chord(event: KeyEvent): string;
export function editorKey(event: KeyEvent): string;
export function allowedKey(rows: Rows, value: string): boolean;
export function removeConflicts(rows: Rows, map: Bindings, actions: Actions): Bindings;
export function restoreBindings(rows: Rows, saved: Bindings, actions: Actions): Bindings;
export function resolveKey(
  commands: Rows,
  paths: string[],
  map: Bindings,
  value: string
): string;
