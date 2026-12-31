import { bookmarkLabel, bookmarks, sortOptions, statusOptions } from "./store";
import { decodeBindings } from "./bindings.c";
import { readData } from "ziran";
import { assigned, bindings } from "./bindings";
import type { Bindings } from "./bindings";
import {
  allowedKey,
  appendBookmarks,
  bindingLabel,
  commandList,
  copyBindings,
  ownerOf,
  removeConflicts,
  resolveKey
} from "./shortcuts.c";
export { chord, displayBinding, editorKey } from "./shortcuts.c";

export const commands = commandList(sortOptions, statusOptions);
type Actions = { shortcut?: string }[];

export function shortcutCommands(): string[][] {
  const paths = bookmarks.value;
  return appendBookmarks(
    commands,
    paths,
    paths.map((path: string) => bookmarkLabel(path, false))
  );
}
export function shortcut(id: string): string {
  return assigned(bindings.value, id);
}
export function shortcutLabel(label: string, id: string): string {
  return bindingLabel(label, shortcut(id));
}
export function shortcutOwner(map: Bindings, value: string): string {
  return ownerOf(shortcutCommands(), map, value);
}
export function activeOwner(value: string): string {
  return shortcutOwner(bindings.value, value);
}
export function allowed(value: string): boolean {
  return allowedKey(commands, value);
}
export function withoutConflicts(map: Bindings, actions: Actions): Bindings {
  return removeConflicts(shortcutCommands(), map, actions);
}
export function loadShortcuts(actions: Actions = []): void {
  bindings.value = decodeBindings(
    shortcutCommands(), readData("explorer", "shortcuts", "{}"), actions
  );
}
export function draftBindings(): Bindings {
  return copyBindings(bindings.value, "");
}
export function resolveShortcut(value: string): string {
  return resolveKey(commands, bookmarks.value, bindings.value, value);
}
