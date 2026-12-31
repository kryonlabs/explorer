#include <zx.h>
#define gtk(name) zx_import("ziran/gtk3/view.c", name)
#define actions(name) zx_import("./actions.c", name)
#define surface(name, props) zx_call(zx_import("ziran/ui/surfaces.c", name), props)
#define read(signal) zx_get(signal, "value")
#define write(signal, value) zx_set(signal, "value", value)
#define eq(value, text) zxv_equal(value, zx(text))
#define push(list, item) zx_method(list, "push", item)
#define field(obj, key) zx_truth(zx_get(obj, key))
static Value managing, editing, draft, problem;
static int initialized;
Value managingSignal(void) {
  if (!initialized) {
    managing = zx_signal(zx_bool(0));
    editing = zx_signal(-1);
    draft = zx_signal(zx_object());
    problem = zx_signal("");
    initialized = 1;
  }
  return managing;
}
void manage(void) {
  managingSignal();
  write(editing, -1);
  write(managing, zx_bool(1));
}
static Value list(void) { return read(zx_call(actions("actionSignal"))); }
static int indexOfEdit(void) { return zx_number(read(editing)); }
static Value blank(void) {
  Value item = zx_props("id", zx_call(actions("newActionId")), "name", "",
                        "command", "", "patterns", "*", "range", "");
  zx_set(item, "types", zx_method(zx_call(actions("actionTypes")), "join", " "));
  return item;
}
static void edit(Value index) {
  Value item = zx_get(list(), index);
  write(draft, zx_truth(item) ? item : blank());
  write(problem, "");
  write(editing, index);
}
static void add(void) { edit(zx(zx_length(list()))); }
static void cancel(Value close) {
  if (indexOfEdit() >= 0)
    write(editing, -1);
  else
    zx_call(close);
}
// Copy on every change so that cancelling never mutates the saved action.
static void update(Value key, Value value) {
  Value old = read(draft), keys = zxv_keys(old), next = zx_object();
  for (int i = 0; i < zx_length(keys); i++) {
    Value name = zx_get(keys, i);
    zx_set(next, name, zx_get(old, name));
  }
  zx_set(next, key, value);
  write(draft, next);
}
static void moveUp(Value at) {
  int i = zx_number(at);
  Value next = zx_method(list(), "slice", 0);
  if (i <= 0 || i >= zx_length(next))
    return;
  Value item = zx_get(next, i);
  zx_set(next, i, zx_get(next, i - 1));
  zx_set(next, i - 1, item);
  zx_call(actions("saveActions"), next);
}
static void removeAction(Value at) {
  Value before = list(), next = zx_array();
  for (int i = 0; i < zx_length(before); i++)
    if (i != zx_number(at))
      push(next, zx_get(before, i));
  zx_call(actions("saveActions"), next);
}
static void save(void) {
  Value item = read(draft), key = zx_get(item, "shortcut"), before = list();
  int at = indexOfEdit();
  Value owner = zx_call(zx_import("./shortcut-state.c", "activeOwner"),
                        zx_truth(key) ? key : zx(""));
  Value error = zx_truth(owner)
                    ? zx_join("Shortcut already assigned to ", owner)
                    : zx_call(zx_import("./action-command.c", "actionProblem"), item);
  write(problem, error);
  if (zx_truth(error))
    return;
  if (zx_truth(key))
    for (int i = 0; i < zx_length(before); i++) {
      Value other = zx_get(before, i);
      if (i != at && zxv_equal(zx_get(other, "shortcut"), key)) {
        write(problem,
              zx_join("Shortcut already assigned to ", zx_get(other, "name")));
        return;
      }
    }
  Value next = zx_method(before, "slice", 0);
  zx_set(next, at, item);
  zx_call(actions("saveActions"), next);
  write(editing, -1);
}
static Value shortcut(Value event) {
  Value key = zx_get(event, "key");
  if (eq(key, "Escape") || eq(key, "Tab"))
    return zx_bool(0);
  if (eq(key, "Control") || eq(key, "Alt") || eq(key, "Shift"))
    return zx_bool(1);
  Value value = eq(key, "Delete") || eq(key, "Backspace")
                    ? zx("")
                    : zx_call(zx_import("./shortcuts.c", "chord"), event);
  if (!zx_truth(value) ||
      zx_truth(zx_call(zx_import("./shortcuts.c", "keyCombination"), value))) {
    update(zx("shortcut"), value);
    write(problem, "");
  } else
    write(
        problem,
        "Use a function key, Ctrl or Alt with a letter, or Ctrl with a digit.");
  return zx_bool(1);
}
static int selected(Value type) {
  return zx_number(zx_method(zx_get(read(draft), "types"), "indexOf", type)) >=
         0;
}
static void toggle(Value type) {
  Value names = zx_call(actions("actionTypes")), types = zx("");
  for (int i = 0; i < zx_length(names); i++) {
    Value name = zx_get(names, i);
    if (selected(name) != zxv_equal(name, type))
      types = zx_join(types, name, " ");
  }
  update(zx("types"), types);
}
static void startup(Value unused) {
  update(zx("startup"), zx_bool(!field(read(draft), "startup")));
}
static Value button(Value label, Value callback) {
  return zx_element("button", zx_props("onClick", callback), zx_list(label));
}
static Value check(Value label, int active, Value callback) {
  Value control = zx_call(gtk("gtk_toggle_button_new_with_label"), label);
  zx_call(gtk("gtk_toggle_button_set_active"), control, zx_bool(active));
  Value pressed = zx_call(gtk("gtk_toggle_button_get_active"), control);
  return zx_element(
      "button", zx_props("onClick", callback, "aria-pressed", pressed),
      zx_list(zx_join(zx_truth(pressed) ? "✓ " : "",
                      zx_call(gtk("gtk_button_get_label"), control))));
}
static Value paragraph(Value text) {
  return zx_element("p", zx_object(), zx_list(text));
}
static Value hint(Value text) {
  return zx_element("p", zx_props("className", "explorer-modal-line"),
                    zx_list(text));
}
static Value group(Value children) {
  return zx_element("div", zx_props("className", "explorer-action-options"),
                    children);
}
static Value input(Value key, Value label, Value placeholder) {
  Value text = zx_get(read(draft), key), entry = zx_call(gtk("gtk_entry_new"));
  zx_call(gtk("gtk_entry_set_text"), entry, zx_truth(text) ? text : zx(""));
  Value props = zx_props("aria-label", label, "value",
                         zx_call(gtk("gtk_entry_get_text"), entry));
  if (zx_truth(placeholder))
    zx_set(props, "placeholder", placeholder);
  if (eq(key, "command"))
    zx_set(props, "style", "width:100%;box-sizing:border-box;");
  if (eq(key, "shortcut"))
    zx_set(props, "onKeyDown", shortcut);
  else
    zx_set(props, "onInput", zx_bind(update, key));
  return zx_element("input", props, zx_array());
}
static Value option(Value title, Value control) {
  return zx_element("div", zx_object(), zx_list(paragraph(title), control));
}
#define entry(key, label, hint) input(zx(key), zx(label), zx(hint))
static Value editor(void) {
  Value types = zx_array(), names = zx_call(actions("actionTypes"));
  for (int i = 0; i < zx_length(names); i++) {
    Value name = zx_get(names, i);
    push(types, check(name, selected(name), zx_bind(toggle, name)));
  }
  Value identity = group(zx_list(
      option(zx("Name"), entry("name", "Action name", "")),
      option(zx("Submenu"), entry("submenu", "Submenu", "Tools/Images"))));
  Value details = group(zx_list(
      option(zx("Patterns (*.png;*.jpg)"),
             entry("patterns", "File patterns", "")),
      option(zx("Theme icon"), entry("icon", "Theme icon", "document-open")),
      option(zx("Description"),
             entry("description", "Action description", ""))));
  Value limits = group(zx_list(
      option(zx("Selection count (1, 2-5 or 3-)"),
             entry("range", "Selection count", "")),
      option(zx("Keyboard shortcut"), entry("shortcut", "Action shortcut",
                                            "Press keys, Delete to clear"))));
  Value children = zx_list(
      identity, paragraph(zx("Command")), entry("command", "Command", ""),
      hint(zx("%f path · %n name · %d parent folder · %% literal percent")),
      hint(zx(
          "Multiple selection requires %F, %N or %D as a separate argument.")),
      details, limits);
  push(children,
       zx_element("div", zx_props("className", "explorer-dialog-actions"),
                  types));
  push(children, paragraph(read(problem)));
  return zx_element("div", zx_object(), children);
}
static Value chooser(void) {
  Value items = list(),
        children =
            zx_list(paragraph(zx("Select an action to edit its command and "
                                 "when it appears in the context menu.")));
  for (int i = 0; i < zx_length(items); i++) {
    Value item = zx_get(items, i), menu = zx_get(item, "submenu"),
          key = zx_get(item, "shortcut");
    Value label = zx_join(zx_truth(menu) ? zx_join(menu, " / ") : zx(""),
                          zx_get(item, "name"),
                          zx_truth(key) ? zx_join("  ", key) : zx(""));
    Value move = zx_element(
        "button",
        zx_props("disabled", zx_bool(i == 0), "onClick", zx_bind(moveUp, i)),
        zx_list("Move up"));
    Value buttons = zx_list(button(label, zx_bind(edit, i)), move,
                            button(zx("Remove"), zx_bind(removeAction, i)));
    push(children,
         zx_element("div", zx_props("className", "explorer-dialog-actions"),
                    buttons));
  }
  push(children,
       zx_element("button", zx_props("onClick", add), zx_list("Add action")));
  return zx_element("div", zx_object(), children);
}
static Value title(void) { return zx("Custom actions"); }
static Value body(void) {
  Value caps =
      zx_call(zx_import("ziran/desktop/desktop", "desktopCapabilities"));
  Value heading = zx_element(
      "h2", zx_props("className", "explorer-modal-title"), zx_list(title()));
  Value warning =
      zx_element("p", zx_props("when", zx_bool(!field(caps, "actions"))),
                 zx_list("Launching commands requires a desktop with full "
                         "filesystem access."));
  return surface(
      "ui_dialog_body",
      zx_props("children", zx_list(heading, warning,
                                   indexOfEdit() < 0 ? chooser() : editor())));
}
static Value footer(Value close) {
  int editingNow = indexOfEdit() >= 0;
  Value buttons = zx_array();
  if (editingNow) {
    Value notify = check(zx("Startup notification"),
                         field(read(draft), "startup"), zx_bind(startup, 0));
    zx_set(zx_get(notify, "props"), "title",
           "Request launch feedback for a graphical application");
    push(buttons, notify);
  }
  push(buttons,
       button(zx(editingNow ? "Cancel" : "Close"), zx_bind(cancel, close)));
  if (editingNow)
    push(buttons,
         zx_element("button", zx_props("onClick", save), zx_list("Save")));
  return surface("ui_dialog_actions", zx_props("children", buttons));
}
static Value opened(void) { return read(managing); }
static double width(void) { return 620; }
Value ActionManager(Value props) {
  Value close = zx_get(props, "close");
  return surface(
      "ui_dialog",
      zx_props("id", "explorer-actions", "open", opened, "label", title,
               "width", width, "scrollable", zx_bool(1), "onCancel",
               zx_bind(cancel, close), "children",
               zx_list(zx_binding(body, 0), zx_binding(footer, close))));
}
