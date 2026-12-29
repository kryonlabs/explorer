import { bookmarkLabel, bookmarks, sortOptions, statusOptions } from "./store";
import { parseJson, readData } from "ziran";
import { assigned, bindings, bookmarkCommand } from "./bindings";
import type { Bindings } from "./bindings";
import type { KeyEvent } from "ziran";

// Default bindings are stable command identifiers. Aliases such as Backspace
// and Ctrl+Insert remain available independently of the primary binding.
export const commands: string[][] = [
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
  ["F12", "Preview pane"],
  ["Ctrl+=", "Zoom in"],
  ["Ctrl+-", "Zoom out"],
  ["Ctrl+0", "Normal size"],
  ["Alt+ArrowLeft", "Back"],
  ["Alt+ArrowRight", "Forward"],
  ["Alt+ArrowUp", "Open parent"],
  ["Alt+Home", "Home"],
  ["Alt+Enter", "Properties"],
  ["Ctrl+Tab", "Next tab"],
  ["Ctrl+Shift+Tab", "Previous tab"],
  ["Ctrl+PageDown", "Next tab · alternate"],
  ["Ctrl+PageUp", "Previous tab · alternate"],
  ["Ctrl+Shift+PageDown", "Move tab right"],
  ["Ctrl+Shift+PageUp", "Move tab left"],
  ["menu.2.cut", "Cut · alternate"],
  ["Ctrl+Insert", "Copy · alternate"],
  ["Shift+Insert", "Paste · alternate"],
  ["Ctrl+R", "Reload · alternate"],
  ["Alt+D", "Edit location · alternate"],
  ["Backspace", "Back · alternate"],
  ["BrowserBack", "Back · dedicated key"],
  ["BrowserForward", "Forward · dedicated key"],
  ["BrowserSearch", "Search · dedicated key"],
  ["BrowserRefresh", "Reload · dedicated key"],
  ["F10", "Open File menu"],
  ["Alt+F", "Open File menu · alternate"],
  ["Alt+E", "Open Edit menu"],
  ["Alt+V", "Open View menu"],
  ["Alt+G", "Open Go menu"],
  ["Alt+B", "Open Bookmarks menu"],
  ["Alt+H", "Open Help menu"],
  ["menu.3.highlights", "Show file highlighting"],
  ["menu.3.expandable", "Expandable folders in Details"],
  ["F1", "Help contents"],
  ["Delete", "Move to Trash or delete"],
  ["menu.1.moveToTrash", "Move to Trash"],
  ["menu.1.removeRecent", "Remove from Recent"],
  ["Shift+Delete", "Delete permanently"],
  ["menu.1.detach", "Detach tab"],
  ["menu.1.parent", "Open Item Location"],
  ["menu.1.run", "Run as program"],
  ["menu.1.sendDesktop", "Create links on Desktop"],
  ["menu.1.sendShortcuts", "Add folders to Shortcuts"],
  ["menu.1.newFile", "New file"],
  ["menu.1.template", "Create from template"],
  ["menu.1.closeOthers", "Close other tabs"],
  ["menu.1.bulk", "Bulk Rename"],
  ["menu.1.restore", "Restore from Trash"],
  ["menu.1.restoreShow", "Restore and Show"],
  ["menu.1.restoreTo", "Restore to Folder"],
  ["menu.1.emptyTrash", "Empty Trash"],
  ["menu.1.defaultApp", "Set default application"],
  ["menu.1.openWith", "Open with"],
  ["menu.1.marks", "Emblems and highlighting"],
  ["menu.1.sendTo", "Send To"],
  ["menu.1.renamers", "Rename with extension"],
  ["menu.2.copyPane", "Copy to other pane"],
  ["menu.2.moveFiles", "Move to other pane"],
  ["menu.2.duplicate", "Duplicate"],
  ["menu.2.makeLink", "Make link"],
  ["menu.2.actions", "Configure Custom Actions"],
  ["menu.2.extensionSettings", "Extension settings"],
  ["menu.2.shortcuts", "Keyboard shortcuts"],
  ["menu.2.preferences", "Preferences"],
  ["menu.2.operations", "File operations"],
  ["menu.3.sort", "Sort by"],
  ["menu.3.clearView", "Reset folder view"],
  ["menu.3.columns", "Configure columns"],
  ["menu.3.toolbar", "Configure toolbar"],
  ["menu.3.movePane", "Move tab to other pane"],
  ["menu.3.statusbar", "Status bar"],
  ["menu.3.pathbar", "Pathbar buttons"],
  ["menu.3.entry", "Location entry"],
  ["menu.4.desktop", "Desktop"],
  ["menu.4.templates", "Templates"],
  ["menu.4.trash", "Open Trash"],
  ["menu.4.recent", "Recent"],
  ["menu.4.network", "Browse Network"],
  ["menu.4.computer", "Computer"],
  ["menu.4.fileSystem", "File System"],
  ["menu.4.connect", "Connect to Server"],
  ["menu.5.renameMark", "Rename bookmark"],
  ["menu.5.removeMark", "Remove bookmark"],
  ["menu.5.upMark", "Move bookmark up"],
  ["menu.5.downMark", "Move bookmark down"],
  ["menu.5.import", "Import GTK bookmarks"],
  ["menu.6.about", "About Explorer"],
  ["menu.sort.ascending", "Sort ascending"],
  ["menu.sort.descending", "Sort descending"],
  ["menu.sort.reverse", "Reverse sort order"]
];
for (const field of sortOptions)
  commands.push(["menu.sort." + field.mode, "Sort by " + field.label]);
for (let i = 0; i < statusOptions.length; i++)
  commands.push(["menu.status." + i, "Status bar · " + statusOptions[i]]);

export function shortcutCommands(): string[][] {
  const result: string[][] = [...commands];
  for (const path of bookmarks.value) {
    const label = bookmarkLabel(path, false);
    const name = label === path ? path : label + " (" + path + ")";
    result.push([bookmarkCommand(path), "Bookmark · " + name]);
  }
  return result;
}
export function shortcut(id: string): string {
  return assigned(bindings.value, id);
}
export function displayBinding(value: string): string {
  if (value === "Ctrl+=") return "Ctrl++";
  return value.replace("Alt+Arrow", "Alt+");
}
export function shortcutLabel(label: string, id: string): string {
  const value = shortcut(id);
  return value ? label + "  " + displayBinding(value) : label;
}
export function shortcutOwner(map: Bindings, value: string): string {
  if (value)
    for (const command of shortcutCommands())
      if (assigned(map, command[0]) === value) return command[1];
  return "";
}
export function activeOwner(value: string): string {
  return shortcutOwner(bindings.value, value);
}
export function chord(event: KeyEvent): string {
  if (event.ctrlKey && !event.altKey && (event.key === "+" || event.key === "="))
    return "Ctrl+=";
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
  for (const [id] of commands) if (!id.startsWith("menu.") && value === id) return true;
  if (
    ["F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F11", "F12"].indexOf(value) >= 0
  )
    return true;
  const key = value.slice(-1);
  if ("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".indexOf(key) < 0) return false;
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
    for (const command of shortcutCommands()) {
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
  for (const command of shortcutCommands()) {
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
  for (const command of shortcutCommands()) {
    const value = assigned(next, command[0]);
    if (value && seen.indexOf(value) >= 0) return;
    seen.push(value);
  }
  bindings.value = withoutConflicts(next, actions);
}
export function draftBindings(): Bindings {
  return { ...bindings.value };
}
export function resolveShortcut(value: string): string {
  if (!value) return "";
  let removed = false;
  for (const command of commands) {
    const id = command[0];
    if (shortcut(id) === value) return id;
    if (value === id) removed = true;
  }
  for (const path of bookmarks.value) {
    const id = bookmarkCommand(path);
    if (bindings.value[id] === value) return id;
  }
  return removed ? "" : value;
}
