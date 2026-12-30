import { signal, writeData } from "ziran";
import { bookmarkCommand, copyBindings, persistedBindings } from "./shortcuts.c";
export { assigned, bookmarkCommand, keyCombination } from "./shortcuts.c";

export type Bindings = Record<string, string>;
export const bindings = signal<Bindings>({});

export function saveBindings(next: Bindings): void {
  writeData("explorer", "shortcuts", JSON.stringify(persistedBindings(next)));
  bindings.value = next;
}

export function forgetBookmarkShortcut(path: string): void {
  const id = bookmarkCommand(path);
  if (bindings.value[id] !== undefined) saveBindings(copyBindings(bindings.value, id));
}
