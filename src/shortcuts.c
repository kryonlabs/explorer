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
    for (int i = 1; i <= 12; i++)
      if (zxv_equal(key, zx_join("F", zx_text(i))))
        return zx_bool(1);
    return zx_bool(0);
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
Value persistedBindings(Value map) {
  Value next = copyBindings(map, zx(""));
  zx_set(next, "Ctrl+Q", assigned(map, zx("Ctrl+Q")));
  return next;
}
Value commandList(Value defaults, Value sort, Value status) {
  Value rows = zx_method(defaults, "slice", 0);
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
