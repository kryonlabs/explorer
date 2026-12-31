#include <zx.h>

#define gtk(name) zx_import("ziran/gtk3/view.c", name)
#define shortcuts(name) zx_import("./shortcut-state.c", name)
#define keys(name) zx_import("./shortcuts.c", name)
#define valueOf(signal) zx_get(signal, "value")
#define set(signal, value) zx_set(signal, "value", value)
#define equals(value, text) zxv_equal(value, zx(text))

static Value editing, draft, message, filter, lastEdited;
static Value actions(void) {
  return valueOf(zx_call(zx_import("./actions.c", "actionSignal")));
}

Value editingSignal(void) {
  if (!zx_truth(editing))
    editing = zx_signal(zx_bool(0));
  return editing;
}
void beginShortcuts(void) {
  draft = zx_signal(zx_call(shortcuts("draftBindings")));
  message = zx_signal("");
  filter = zx_signal(zx_call(gtk("gtk_entry_new")));
  lastEdited = zx_signal("");
  set(editingSignal(), zx_bool(1));
}

static Value assigned(Value id) {
  return zx_call(keys("assigned"), valueOf(draft), id);
}
static Value display(Value key) {
  return zx_call(keys("displayBinding"), key);
}
static Value assign(Value id, Value event) {
  Value key = zx_get(event, "key");
  if (equals(key, "Escape") ||
      (equals(key, "Tab") && !zx_truth(zx_get(event, "ctrlKey"))))
    return zx_bool(0);
  if (equals(key, "Control") || equals(key, "Alt") || equals(key, "Shift") ||
      equals(key, "Meta"))
    return zx_bool(1);
  Value binding = zx_call(keys("editorKey"), event);
  if (!zx_truth(zx_call(shortcuts("allowed"), binding))) {
    set(message,
        "Use a function key, Ctrl or Alt with a letter, or Ctrl with a digit.");
    return zx_bool(1);
  }
  if (zx_truth(binding) && !zxv_equal(assigned(id), binding)) {
    Value owner = zx_call(shortcuts("shortcutOwner"), valueOf(draft), binding);
    Value custom = actions();
    for (int i = 0; i < zx_length(custom); i++) {
      Value action = zx_get(custom, i);
      if (zxv_equal(zx_get(action, "shortcut"), binding))
        owner = zx_get(action, "name");
    }
    if (zx_truth(owner)) {
      set(message, zx_join(display(binding), " is assigned to ", owner));
      return zx_bool(1);
    }
  }
  set(message, "");
  // Keep the focused row mounted when filtering by its previous shortcut.
  set(lastEdited, id);
  Value next =
      zx_call(zx_import("./shortcuts.c", "copyBindings"), valueOf(draft), id);
  zx_set(next, id, binding);
  set(draft, next);
  return zx_bool(1);
}
static void search(Value text) {
  set(lastEdited, "");
  Value entry = zx_call(gtk("gtk_entry_new"));
  zx_call(gtk("gtk_entry_set_text"), entry, text);
  set(filter, entry);
}
static void reset(void) {
  set(lastEdited, "");
  set(draft, zx_call(shortcuts("withoutConflicts"), zx_object(), actions()));
  set(message, "");
}
static void save(Value close) {
  zx_call(zx_import("./binding-state.c", "saveBindings"), valueOf(draft));
  zx_call(close);
}
static Value row(Value id, Value name, Value label, int index) {
  Value caption = zx_element("p", zx_props("style", "flex:1"), zx_list(name));
  Value input = zx_element("input",
                           zx_props("id", zx_join("binding-", zx_text(index)),
                                    "style", "width:190px", "aria-label", name,
                                    "value", label, "placeholder", "Unassigned",
                                    "onKeyDown", zx_bind(assign, id)),
                           zx_array());
  return zx_element("div", zx_props("className", "explorer-tool-row"),
                    zx_list(caption, input));
}
static Value body(void) {
  Value text = zx_call(gtk("gtk_entry_get_text"), valueOf(filter));
  Value query = zx_method(zx_method(text, "trim"), "toLowerCase");
  Value children = zx_list(
      zx_element("h2", zx_props("className", "explorer-modal-title"),
                 zx_list("Keyboard shortcuts")),
      zx_element(
          "p", zx_object(),
          zx_list("Press a new shortcut in a field or Delete to clear it.")),
      zx_element("input",
                 zx_props("id", "shortcut-filter", "aria-label",
                          "Filter shortcuts", "placeholder",
                          "Filter by action or key", "value", text, "onInput",
                          search),
                 zx_array()));
  Value commands = zx_call(shortcuts("shortcutCommands"));
  int matches = 0;
  for (int i = 0; i < zx_length(commands); i++) {
    Value command = zx_get(commands, i), id = zx_get(command, 0),
          name = zx_get(command, 1);
    Value label = display(assigned(id));
    if (zx_truth(query) && !zxv_equal(id, valueOf(lastEdited))) {
      Value candidate = zx_method(zx_join(name, " ", label), "toLowerCase");
      if (!zx_truth(zx_method(candidate, "includes", query)))
        continue;
    }
    zx_method(children, "push", row(id, name, label, i));
    matches++;
  }
  if (!matches)
    zx_method(children, "push",
              zx_element("p", zx_object(), zx_list("No matching shortcuts")));
  return zx_call(zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
                 zx_props("children", children));
}
static Value buttons(Value close) {
  Value children = zx_list(
      zx_element("p",
                 zx_props("when", zx_bool(zx_truth(valueOf(message))), "style",
                          "flex:1"),
                 zx_list(valueOf(message))),
      zx_element("button", zx_props("onClick", reset), zx_list("Reset")),
      zx_element("button", zx_props("onClick", close), zx_list("Cancel")),
      zx_element("button", zx_props("onClick", zx_bind(save, close)),
                 zx_list("Save")));
  return zx_call(zx_import("ziran/ui/surfaces.c", "ui_dialog_actions"),
                 zx_props("children", children));
}
static Value isOpen(void) { return valueOf(editing); }
static Value label(void) { return zx("Keyboard shortcuts"); }
static double width(void) { return 510; }
Value ShortcutEditor(Value props) {
  Value close = zx_get(props, "close");
  return zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog"),
      zx_props("id", "explorer-shortcuts", "open", isOpen, "label", label,
               "width", width, "scrollable", zx_bool(1), "onCancel", close,
               "children",
               zx_list(zx_binding(body, 0), zx_binding(buttons, close))));
}
