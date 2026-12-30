import { signal } from "ziran";
import { startEditor } from "./shortcut-editor.c";
export { ShortcutEditor } from "./shortcut-editor.c";

export const editingShortcuts = signal(false);
export function beginShortcuts(): void {
  startEditor(editingShortcuts);
}
