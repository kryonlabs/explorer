import { signal, writeData } from "ziran";

export type Bindings = Record<string, string>;
export const bindings = signal<Bindings>({});

// Shortcuts and custom actions use the same modifier order and reserved keys.
// Plain typing selects files, Alt+1…9 changes tabs and Shift+F10 opens a menu.
export function keyCombination(value: string): boolean {
  let key = value;
  const ctrl = key.startsWith("Ctrl+");
  if (ctrl) key = key.slice(5);
  const alt = key.startsWith("Alt+");
  if (alt) key = key.slice(4);
  if (key.startsWith("Shift+")) key = key.slice(6);
  if (key.startsWith("F") && key.length > 1) {
    const n = Number(key.slice(1));
    return (
      value !== "Shift+F10" &&
      n >= 1 && n <= 12 && n === Math.floor(n) && key === "F" + n
    );
  }
  if (key.length !== 1 || (!ctrl && !alt)) return false;
  if (!ctrl && "123456789".indexOf(key) >= 0) return false;
  return "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".indexOf(key) >= 0;
}

export function assigned(map: Bindings, id: string): string {
  return typeof map[id] === "string" ? map[id] : id.startsWith("menu.") ? "" : id;
}
export function saveBindings(next: Bindings): void {
  writeData(
    "explorer",
    "shortcuts",
    JSON.stringify({ ...next, "Ctrl+Q": assigned(next, "Ctrl+Q") })
  );
  bindings.value = next;
}

// A bookmark keeps its shortcut when its label or menu position changes.
export function bookmarkCommand(path: string): string {
  return "menu.5.bm" + path;
}

export function forgetBookmarkShortcut(path: string): void {
  const id = bookmarkCommand(path);
  if (bindings.value[id] === undefined) return;
  const next: Bindings = {};
  for (const key of Object.keys(bindings.value))
    if (key !== id) next[key] = bindings.value[key];
  saveBindings(next);
}
