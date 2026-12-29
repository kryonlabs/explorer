import { signal, parseJson, readData, writeData } from "ziran";
import type { KeyEvent } from "ziran";

// Default bindings are stable command identifiers. Aliases such as Backspace
// and Ctrl+Insert remain available independently of the primary binding.
export const commands = [
  ["F2", "Rename"],
  ["Ctrl+Shift+N", "New folder"],
  ["Ctrl+T", "New tab"],
  ["Ctrl+N", "New window"],
  ["Ctrl+W", "Close tab"],
  ["Ctrl+Shift+T", "Reopen closed tab"],
  ["Ctrl+Q", "Close window"],
  ["Ctrl+Shift+W", "Close all windows"],
  ["Ctrl+X", "Cut"],
  ["Ctrl+C", "Copy"],
  ["Ctrl+V", "Paste"],
  ["Ctrl+Z", "Undo"],
  ["Ctrl+Shift+Z", "Redo"],
  ["Ctrl+A", "Select all"],
  ["Ctrl+Shift+A", "Unselect all"],
  ["Ctrl+Shift+I", "Invert selection"],
  ["Ctrl+S", "Select by pattern"],
  ["Ctrl+F", "Search"],
  ["Ctrl+L", "Edit location"],
  ["Ctrl+D", "Add bookmark"],
  ["Ctrl+Shift+D", "Download from server"],
  ["Ctrl+O", "Open"],
  ["Ctrl+Shift+O", "Open in new window"],
  ["Ctrl+Shift+P", "Open in new tab"],
  ["Ctrl+P", "Preview"],
  ["Ctrl+Shift+E", "Change permissions"],
  ["Ctrl+Shift+G", "Change group"],
  ["Ctrl+1", "Icons"],
  ["Ctrl+2", "Detailed list"],
  ["Ctrl+3", "Compact list"],
  ["Ctrl+H", "Show hidden files"],
  ["Ctrl+B", "Places"],
  ["Ctrl+E", "Folder tree"],
  ["Ctrl+M", "Menu bar"],
  ["F3", "Split view"],
  ["F4", "Open Terminal here"],
  ["F5", "Reload"],
  ["F6", "Other pane"],
  ["F9", "Toggle sidebar"],
  ["F12", "Preview pane"]
];
export type Bindings = Record<string, string>;
const bindings = signal<Bindings>({});
export function assigned(map: Bindings, id: string): string {
  return typeof map[id] === "string" ? map[id] : id;
}
export function shortcut(id: string): string {
  return assigned(bindings.value, id);
}
export function shortcutLabel(label: string, id: string): string {
  const value = shortcut(id);
  return value ? label + "  " + value : label;
}
export function shortcutOwner(map: Bindings, value: string): string {
  if (value)
    for (const command of commands)
      if (assigned(map, command[0]) === value) return command[1];
  return "";
}
export function activeOwner(value: string): string {
  return shortcutOwner(bindings.value, value);
}
export function chord(event: KeyEvent): string {
  const key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
  return (
    (event.ctrlKey ? "Ctrl+" : "") +
    (event.altKey ? "Alt+" : "") +
    (event.shiftKey ? "Shift+" : "") +
    key
  );
}
export function allowed(value: string): boolean {
  if (!value) return true;
  if (
    ["F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F11", "F12"].indexOf(value) >= 0
  )
    return true;
  const key = value.slice(-1);
  if ("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".indexOf(key) < 0) return false;
  if (["Ctrl+R", "Ctrl+0"].indexOf(value) >= 0) return false;
  return (
    ["Ctrl+", "Ctrl+Alt+", "Ctrl+Shift+", "Ctrl+Alt+Shift+"].indexOf(
      value.slice(0, -1)
    ) >= 0
  );
}
export function withoutConflicts(
  map: Bindings,
  actions: { shortcut?: string }[]
): Bindings {
  const next = { ...map };
  for (const action of actions) {
    if (!action.shortcut) continue;
    for (const command of commands) {
      if (assigned(next, command[0]) === action.shortcut) next[command[0]] = "";
    }
  }
  return next;
}
export function loadShortcuts(actions: { shortcut?: string }[] = []): void {
  const result = parseJson(readData("explorer", "shortcuts", "{}"));
  bindings.value = withoutConflicts({}, actions);
  if (!result.ok || !result.value || typeof result.value !== "object") return;
  const saved = result.value as Bindings;
  const next: Bindings = {};
  for (const command of commands) {
    const id = command[0];
    const value = saved[id];
    if (typeof value === "string" && allowed(value)) next[id] = value;
  }
  // Older shortcut files used Ctrl+Shift+W for the current window. Keep custom
  // bindings scoped to one window when restoring those files.
  if (
    saved["Ctrl+Q"] === undefined &&
    next["Ctrl+Shift+W"] !== undefined &&
    next["Ctrl+Shift+W"] !== "Ctrl+Shift+W"
  ) {
    next["Ctrl+Q"] = next["Ctrl+Shift+W"];
    next["Ctrl+Shift+W"] = "";
  }
  const seen: string[] = [];
  for (const command of commands) {
    const value = assigned(next, command[0]);
    if (value && seen.indexOf(value) >= 0) return;
    seen.push(value);
  }
  bindings.value = withoutConflicts(next, actions);
}
export function draftBindings(): Bindings {
  return { ...bindings.value };
}
export function saveBindings(next: Bindings): void {
  writeData(
    "explorer",
    "shortcuts",
    JSON.stringify({ ...next, "Ctrl+Q": assigned(next, "Ctrl+Q") })
  );
  bindings.value = next;
}
export function resolveShortcut(value: string): string {
  let removed = false;
  for (const command of commands) {
    const id = command[0];
    if (shortcut(id) === value) return id;
    if (value === id) removed = true;
  }
  return removed ? "" : value;
}
