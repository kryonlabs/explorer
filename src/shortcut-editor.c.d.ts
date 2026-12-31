import type { Element } from "ziran";
export function editingSignal(): { value: boolean };
export function beginShortcuts(): void;
export function ShortcutEditor(props: { close: () => void }): Element;
