import { bookmarkLabel, bookmarks, sortOptions, statusOptions } from "./store";
import { parseJson, readData } from "ziran";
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
  resolveKey,
  restoreBindings
} from "./shortcuts.c";
export { chord, displayBinding, editorKey } from "./shortcuts.c";

// Default bindings are stable command identifiers. Aliases such as Backspace
// and Ctrl+Insert remain available independently of the primary binding.
const defaults: string[][] = [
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
  ["menu.application", "Open application menu"],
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
export const commands = commandList(defaults, sortOptions, statusOptions);
type Actions = { shortcut?: string }[];

export function shortcutCommands(): string[][] {
  const paths = bookmarks.value;
  return appendBookmarks(
    commands,
    paths,
    paths.map((path) => bookmarkLabel(path, false))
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
  const result = parseJson(readData("explorer", "shortcuts", "{}"));
  const saved =
    result.ok && result.value && typeof result.value === "object"
      ? (result.value as Bindings)
      : {};
  bindings.value = restoreBindings(shortcutCommands(), saved, actions);
}
export function draftBindings(): Bindings {
  return copyBindings(bindings.value, "");
}
export function resolveShortcut(value: string): string {
  return resolveKey(commands, bookmarks.value, bindings.value, value);
}
