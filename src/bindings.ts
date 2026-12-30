import { signal, writeData } from "ziran";
import { encodeBindings, withoutBookmark } from "./bindings.c";
export { assigned, bookmarkCommand, keyCombination } from "./shortcuts.c";

export type Bindings = Record<string, string>;
export const bindings = signal<Bindings>({});

export function saveBindings(next: Bindings): void {
  writeData("explorer", "shortcuts", encodeBindings(next));
  bindings.value = next;
}

export function forgetBookmarkShortcut(path: string): void {
  const next = withoutBookmark(bindings.value, path);
  if (next) saveBindings(next);
}
