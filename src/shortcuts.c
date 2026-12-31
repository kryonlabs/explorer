#include <zx.h>

#define same(a, b) zxv_equal(a, zx(b))
#define starts(a, b) zxv_truth(zx_method(a, "startsWith", b))
#define length(a) ((int)zxv_length(a))
#define idAt(rows, i) zx_get(zx_get(rows, i), 0)

// Reserve plain typing, tab numbers and the context-menu shortcut.
Value keyCombination(Value value) {
  Value key = value;
  int ctrl = starts(key, "Ctrl+");
  if (ctrl)
    key = zx_method(key, "slice", 5);
  int alt = starts(key, "Alt+");
  if (alt)
    key = zx_method(key, "slice", 4);
  if (starts(key, "Shift+"))
    key = zx_method(key, "slice", 6);
  if (starts(key, "F") && length(key) > 1) {
    if (same(value, "Shift+F10"))
      return zx_bool(0);
    Value code =
        zx_call(zx_import("ziran/gtk3/gdk.c", "gdk_keyval_from_name"), key);
    // GDK_KEY_F1 through GDK_KEY_F35. Only store canonical accelerator names.
    return zx_bool(
        zx_number(code) >= 0xffbe && zx_number(code) <= 0xffe0 &&
        zxv_equal(key, zx_call(zx_import("ziran/gtk3/gdk.c", "gdk_keyval_name"),
                               code)));
  }
  if (length(key) != 1 || (!ctrl && !alt))
    return zx_bool(0);
  if (!ctrl && zx_number(zx_method(zx("123456789"), "indexOf", key)) >= 0)
    return zx_bool(0);
  return zx_bool(zx_number(zx_method(zx("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"),
                                     "indexOf", key)) >= 0);
}
Value assigned(Value map, Value id) {
  Value value = zx_get(map, id);
  if (zxv_is_string(value))
    return value;
  // Keep command IDs and saved assignments stable across locale changes.
  if (same(id, "Alt+F") || same(id, "Alt+G") || same(id, "Alt+B") ||
      same(id, "Alt+H"))
    return zx_call(zx_import("./sidebar-labels.c", "sidebarLabel"), id);
  return starts(id, "menu.") ? zx("") : id;
}
Value bookmarkCommand(Value path) { return zx_join("menu.5.bm", path); }
Value copyBindings(Value map, Value omit) {
  Value keys = zxv_keys(map), next = zx_object();
  for (int i = 0; i < length(keys); i++) {
    Value key = zx_get(keys, i);
    if (!zxv_equal(key, omit))
      zx_set(next, key, zx_get(map, key));
  }
  return next;
}
// Stable command identifiers also serve as defaults. Menu commands without
// a physical accelerator start unassigned. Keep alternate keys independent.
Value commandList(Value sort, Value status) {
  Value rows = zx_array();
  zx_method(rows, "push", zx_list("F2", "Rename"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+N", "New folder"));
  zx_method(rows, "push", zx_list("Ctrl+T", "New tab"));
  zx_method(rows, "push", zx_list("Ctrl+N", "New window"));
  zx_method(rows, "push", zx_list("Ctrl+W", "Close tab"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+T", "Reopen closed tab"));
  zx_method(rows, "push", zx_list("Ctrl+Q", "Close window"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+W", "Close all windows"));
  zx_method(rows, "push", zx_list("Ctrl+X", "Cut"));
  zx_method(rows, "push", zx_list("Ctrl+C", "Copy"));
  zx_method(rows, "push", zx_list("Ctrl+V", "Paste"));
  zx_method(rows, "push", zx_list("Ctrl+Z", "Undo"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+Z", "Redo"));
  zx_method(rows, "push", zx_list("Ctrl+A", "Select all"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+A", "Unselect all"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+I", "Invert selection"));
  zx_method(rows, "push", zx_list("Ctrl+S", "Select by pattern"));
  zx_method(rows, "push", zx_list("Ctrl+F", "Search"));
  zx_method(rows, "push", zx_list("Ctrl+L", "Edit location"));
  zx_method(rows, "push", zx_list("Ctrl+D", "Add bookmark"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+D", "Download from server"));
  zx_method(rows, "push", zx_list("Ctrl+O", "Open"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+O", "Open in new window"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+P", "Open in new tab"));
  zx_method(rows, "push", zx_list("Ctrl+P", "Preview"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+E", "Change permissions"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+G", "Change group"));
  zx_method(rows, "push", zx_list("Ctrl+1", "Icons"));
  zx_method(rows, "push", zx_list("Ctrl+2", "Detailed list"));
  zx_method(rows, "push", zx_list("Ctrl+3", "Compact list"));
  zx_method(rows, "push", zx_list("Ctrl+H", "Show hidden files"));
  zx_method(rows, "push", zx_list("Ctrl+B", "Places"));
  zx_method(rows, "push", zx_list("Ctrl+E", "Folder tree"));
  zx_method(rows, "push", zx_list("Ctrl+M", "Menu bar"));
  zx_method(rows, "push", zx_list("F3", "Split view"));
  zx_method(rows, "push", zx_list("F4", "Open Terminal here"));
  zx_method(rows, "push", zx_list("F5", "Reload"));
  zx_method(rows, "push", zx_list("F6", "Other pane"));
  zx_method(rows, "push", zx_list("F9", "Toggle sidebar"));
  zx_method(rows, "push", zx_list("F12", "Preview pane"));
  zx_method(rows, "push", zx_list("Ctrl+=", "Zoom in"));
  zx_method(rows, "push", zx_list("Ctrl+-", "Zoom out"));
  zx_method(rows, "push", zx_list("Ctrl+0", "Normal size"));
  zx_method(rows, "push", zx_list("Alt+ArrowLeft", "Back"));
  zx_method(rows, "push", zx_list("Alt+ArrowRight", "Forward"));
  zx_method(rows, "push", zx_list("Alt+ArrowUp", "Open parent"));
  zx_method(rows, "push", zx_list("Alt+Home", "Home"));
  zx_method(rows, "push", zx_list("Alt+Enter", "Properties"));
  zx_method(rows, "push", zx_list("Ctrl+Tab", "Next tab"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+Tab", "Previous tab"));
  zx_method(rows, "push", zx_list("Ctrl+PageDown", "Next tab · alternate"));
  zx_method(rows, "push", zx_list("Ctrl+PageUp", "Previous tab · alternate"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+PageDown", "Move tab right"));
  zx_method(rows, "push", zx_list("Ctrl+Shift+PageUp", "Move tab left"));
  zx_method(rows, "push", zx_list("menu.2.cut", "Cut · alternate"));
  zx_method(rows, "push", zx_list("Ctrl+Insert", "Copy · alternate"));
  zx_method(rows, "push", zx_list("Shift+Insert", "Paste · alternate"));
  zx_method(rows, "push", zx_list("Ctrl+R", "Reload · alternate"));
  zx_method(rows, "push", zx_list("Alt+D", "Edit location · alternate"));
  zx_method(rows, "push", zx_list("Backspace", "Back · alternate"));
  zx_method(rows, "push", zx_list("BrowserBack", "Back · dedicated key"));
  zx_method(rows, "push", zx_list("BrowserForward", "Forward · dedicated key"));
  zx_method(rows, "push", zx_list("BrowserSearch", "Search · dedicated key"));
  zx_method(rows, "push", zx_list("BrowserRefresh", "Reload · dedicated key"));
  zx_method(rows, "push", zx_list("menu.application", "Open application menu"));
  zx_method(rows, "push", zx_list("F10", "Open File menu"));
  zx_method(rows, "push", zx_list("Alt+F", "Open File menu · alternate"));
  zx_method(rows, "push", zx_list("Alt+E", "Open Edit menu"));
  zx_method(rows, "push", zx_list("Alt+V", "Open View menu"));
  zx_method(rows, "push", zx_list("Alt+G", "Open Go menu"));
  zx_method(rows, "push", zx_list("Alt+B", "Open Bookmarks menu"));
  zx_method(rows, "push", zx_list("Alt+H", "Open Help menu"));
  zx_method(rows, "push",
            zx_list("menu.3.highlights", "Show file highlighting"));
  zx_method(rows, "push",
            zx_list("menu.3.expandable", "Expandable folders in Details"));
  zx_method(rows, "push", zx_list("F1", "Help contents"));
  zx_method(rows, "push", zx_list("Delete", "Move to Trash or delete"));
  zx_method(rows, "push", zx_list("menu.1.moveToTrash", "Move to Trash"));
  zx_method(rows, "push", zx_list("menu.1.removeRecent", "Remove from Recent"));
  zx_method(rows, "push", zx_list("Shift+Delete", "Delete permanently"));
  zx_method(rows, "push", zx_list("menu.1.detach", "Detach tab"));
  zx_method(rows, "push", zx_list("menu.1.parent", "Open Item Location"));
  zx_method(rows, "push", zx_list("menu.1.run", "Run as program"));
  zx_method(rows, "push",
            zx_list("menu.1.sendDesktop", "Create links on Desktop"));
  zx_method(rows, "push",
            zx_list("menu.1.sendShortcuts", "Add folders to Shortcuts"));
  zx_method(rows, "push", zx_list("menu.1.newFile", "New file"));
  zx_method(rows, "push", zx_list("menu.1.template", "Create from template"));
  zx_method(rows, "push", zx_list("menu.1.closeOthers", "Close other tabs"));
  zx_method(rows, "push", zx_list("menu.1.bulk", "Bulk Rename"));
  zx_method(rows, "push", zx_list("menu.1.restore", "Restore from Trash"));
  zx_method(rows, "push", zx_list("menu.1.restoreShow", "Restore and Show"));
  zx_method(rows, "push", zx_list("menu.1.restoreTo", "Restore to Folder"));
  zx_method(rows, "push", zx_list("menu.1.emptyTrash", "Empty Trash"));
  zx_method(rows, "push",
            zx_list("menu.1.defaultApp", "Set default application"));
  zx_method(rows, "push", zx_list("menu.1.openWith", "Open with"));
  zx_method(rows, "push", zx_list("menu.1.marks", "Emblems and highlighting"));
  zx_method(rows, "push", zx_list("menu.1.sendTo", "Send To"));
  zx_method(rows, "push", zx_list("menu.1.renamers", "Rename with extension"));
  zx_method(rows, "push", zx_list("menu.2.copyPane", "Copy to other pane"));
  zx_method(rows, "push", zx_list("menu.2.moveFiles", "Move to other pane"));
  zx_method(rows, "push", zx_list("menu.2.duplicate", "Duplicate"));
  zx_method(rows, "push", zx_list("menu.2.makeLink", "Make link"));
  zx_method(rows, "push",
            zx_list("menu.2.actions", "Configure Custom Actions"));
  zx_method(rows, "push",
            zx_list("menu.2.extensionSettings", "Extension settings"));
  zx_method(rows, "push", zx_list("menu.2.shortcuts", "Keyboard shortcuts"));
  zx_method(rows, "push", zx_list("menu.2.preferences", "Preferences"));
  zx_method(rows, "push", zx_list("menu.2.operations", "File operations"));
  zx_method(rows, "push", zx_list("menu.3.sort", "Sort by"));
  zx_method(rows, "push", zx_list("menu.3.clearView", "Reset folder view"));
  zx_method(rows, "push", zx_list("menu.3.columns", "Configure columns"));
  zx_method(rows, "push", zx_list("menu.3.toolbar", "Configure toolbar"));
  zx_method(rows, "push", zx_list("menu.3.movePane", "Move tab to other pane"));
  zx_method(rows, "push", zx_list("menu.3.statusbar", "Status bar"));
  zx_method(rows, "push", zx_list("menu.3.pathbar", "Pathbar buttons"));
  zx_method(rows, "push", zx_list("menu.3.entry", "Location entry"));
  zx_method(rows, "push", zx_list("menu.4.desktop", "Desktop"));
  zx_method(rows, "push", zx_list("menu.4.templates", "Templates"));
  zx_method(rows, "push", zx_list("menu.4.trash", "Open Trash"));
  zx_method(rows, "push", zx_list("menu.4.recent", "Recent"));
  zx_method(rows, "push", zx_list("menu.4.network", "Browse Network"));
  zx_method(rows, "push", zx_list("menu.4.computer", "Computer"));
  zx_method(rows, "push", zx_list("menu.4.fileSystem", "File System"));
  zx_method(rows, "push", zx_list("menu.4.connect", "Connect to Server"));
  zx_method(rows, "push", zx_list("menu.5.renameMark", "Rename bookmark"));
  zx_method(rows, "push", zx_list("menu.5.removeMark", "Remove bookmark"));
  zx_method(rows, "push", zx_list("menu.5.upMark", "Move bookmark up"));
  zx_method(rows, "push", zx_list("menu.5.downMark", "Move bookmark down"));
  zx_method(rows, "push", zx_list("menu.5.import", "Import GTK bookmarks"));
  zx_method(rows, "push", zx_list("menu.6.about", "About File Manager"));
  zx_method(rows, "push", zx_list("menu.sort.ascending", "Sort ascending"));
  zx_method(rows, "push", zx_list("menu.sort.descending", "Sort descending"));
  zx_method(rows, "push", zx_list("menu.sort.reverse", "Reverse sort order"));
  for (int i = 0; i < length(sort); i++) {
    Value field = zx_get(sort, i);
    zx_method(rows, "push",
              zx_list(zx_join("menu.sort.", zx_get(field, "mode")),
                      zx_join("Sort by ", zx_get(field, "label"))));
  }
  for (int i = 0; i < length(status); i++)
    zx_method(rows, "push",
              zx_list(zx_join("menu.status.", zx_text(i)),
                      zx_join("Status bar · ", zx_get(status, i))));
  return rows;
}
Value appendBookmarks(Value commands, Value paths, Value labels) {
  Value rows = zx_method(commands, "slice", 0);
  for (int i = 0; i < length(paths); i++) {
    Value path = zx_get(paths, i), label = zx_get(labels, i);
    Value name =
        zxv_equal(label, path) ? path : zx_join(label, " (", path, ")");
    zx_method(rows, "push",
              zx_list(bookmarkCommand(path), zx_join("Bookmark · ", name)));
  }
  return rows;
}
Value displayBinding(Value value) {
  if (same(value, "Alt+Enter"))
    return zx_call(zx_import("./sidebar-labels.c", "sidebarLabel"),
                   "Alt+Return");
  if (starts(value, "Ctrl+Shift+"))
    return zx_method(value, "replace", "Ctrl+Shift+",
                     zx_call(zx_import("./sidebar-labels.c", "sidebarLabel"),
                             "Shift+Ctrl+"));
  if (same(value, "Ctrl+="))
    return zx("Ctrl++");
  return zx_method(value, "replace", "Alt+Arrow", "Alt+");
}
Value bindingLabel(Value label, Value value) {
  return zxv_truth(value) ? zx_join(label, "  ", displayBinding(value)) : label;
}
Value ownerOf(Value rows, Value map, Value value) {
  if (zxv_truth(value))
    for (int i = 0; i < length(rows); i++)
      if (zxv_equal(assigned(map, idAt(rows, i)), value))
        return zx_get(zx_get(rows, i), 1);
  return zx("");
}
Value chord(Value event) {
  Value key = zx_get(event, "key");
  int ctrl = zxv_truth(zx_get(event, "ctrlKey")),
      alt = zxv_truth(zx_get(event, "altKey")),
      shift = zxv_truth(zx_get(event, "shiftKey"));
  if (ctrl && !alt && (same(key, "+") || same(key, "=")))
    return zx("Ctrl+=");
  if (length(key) == 1)
    key = zx_method(key, "toUpperCase");
  return zx_join(ctrl ? zx("Ctrl+") : zx(""), alt ? zx("Alt+") : zx(""),
                 shift ? zx("Shift+") : zx(""), key);
}
Value allowedKey(Value rows, Value value) {
  if (!zxv_truth(value))
    return zx_bool(1);
  if (!starts(value, "menu."))
    for (int i = 0; i < length(rows); i++)
      if (zxv_equal(idAt(rows, i), value))
        return zx_bool(1);
  return keyCombination(value);
}
Value removeConflicts(Value rows, Value map, Value actions) {
  Value next = copyBindings(map, zx(""));
  for (int i = 0; i < length(actions); i++) {
    Value key = zx_get(zx_get(actions, i), "shortcut");
    if (!zxv_truth(key))
      continue;
    for (int j = 0; j < length(rows); j++) {
      Value id = idAt(rows, j);
      if (zxv_equal(assigned(next, id), key))
        zx_set(next, id, "");
    }
  }
  return next;
}
Value restoreBindings(Value rows, Value saved, Value actions) {
  Value next = zx_object();
  for (int i = 0; i < length(rows); i++) {
    Value id = idAt(rows, i), value = zx_get(saved, id);
    if (zxv_is_string(value) && zxv_truth(allowedKey(rows, value)))
      zx_set(next, id, value);
  }
  // Legacy files used Ctrl+Shift+W for closing only the current window.
  Value legacy = zx_get(next, "Ctrl+Shift+W");
  if (zxv_equal(zx_get(saved, "Ctrl+Q"), zxv_undefined()) &&
      zxv_is_string(legacy) && !same(legacy, "Ctrl+Shift+W")) {
    zx_set(next, "Ctrl+Q", legacy);
    zx_set(next, "Ctrl+Shift+W", "");
  }
  Value seen = zx_array();
  for (int i = 0; i < length(rows); i++) {
    Value value = assigned(next, idAt(rows, i));
    if (!zxv_truth(value))
      continue;
    if (zx_number(zx_method(seen, "indexOf", value)) >= 0)
      return removeConflicts(rows, zx_object(), actions);
    zx_method(seen, "push", value);
  }
  return removeConflicts(rows, next, actions);
}
// Preserve the original key in chord() so the dispatcher translates aliases
// to their canonical command even when no custom map has been saved.
static Value canonical(Value key) {
  if (same(key, "Ctrl+KP_Add"))
    return zx("Ctrl+=");
  if (same(key, "Ctrl+KP_Subtract"))
    return zx("Ctrl+-");
  if (same(key, "Ctrl+KP_0"))
    return zx("Ctrl+0");
  if (same(key, "KP_Delete"))
    return zx("Delete");
  if (same(key, "Shift+KP_Delete"))
    return zx("Shift+Delete");
  if (same(key, "Ctrl+Shift+ISO_Left_Tab"))
    return zx("Ctrl+Shift+Tab");
  if (same(key, "Back"))
    return zx("BrowserBack");
  if (same(key, "Forward"))
    return zx("BrowserForward");
  if (same(key, "Search"))
    return zx("BrowserSearch");
  if (same(key, "Reload"))
    return zx("BrowserRefresh");
  return key;
}
Value resolveKey(Value commands, Value paths, Value map, Value value) {
  if (!zxv_truth(value))
    return zx("");
  Value key = canonical(value);
  int removed = 0;
  for (int i = 0; i < length(commands); i++) {
    Value id = idAt(commands, i);
    if (zxv_equal(assigned(map, id), key))
      return id;
    if (zxv_equal(key, id))
      removed = 1;
  }
  for (int i = 0; i < length(paths); i++) {
    Value id = bookmarkCommand(zx_get(paths, i));
    if (zxv_equal(zx_get(map, id), key))
      return id;
  }
  return removed ? zx("") : key;
}
Value editorKey(Value event) {
  Value key = zx_get(event, "key");
  if (same(key, "Backspace") ||
      ((same(key, "Delete") || same(key, "KP_Delete")) &&
       !zxv_truth(zx_get(event, "shiftKey"))))
    return zx("");
  return canonical(chord(event));
}
