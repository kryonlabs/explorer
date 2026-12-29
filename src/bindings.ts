import { signal, writeData } from "ziran";

export type Bindings = Record<string, string>;
export const bindings = signal<Bindings>({});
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
