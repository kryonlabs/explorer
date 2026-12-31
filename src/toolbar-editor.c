#include "desktop-client.h"
#include <zx.h>
#define gtk(name) zx_import("ziran/gtk3/view.c", name)
#define toolbar(name) zx_import("./toolbar.c", name)
#define valueOf(signal) zx_get(signal, "value")
#define set(signal, value) zx_set(signal, "value", value)

static Value editing, draft, symbols, custom;
static Value orderWithActions(Value order) {
  Value ids = zx_array();
  custom = zx_call(zx_import("./actions.c", "customFolderActions"));
  for (int i = 0; i < zx_length(custom); i++) {
    Value id = zx_get(zx_get(custom, i), "id");
    zx_method(ids, "push", zx_truth(id) ? id : zx(""));
  }
  return zx_call(toolbar("withActions"), order, ids);
}
static Value toggle(Value active) {
  Value button =
      zx_call(gtk("gtk_toggle_button_new_with_label"), "Symbolic Icons");
  zx_call(gtk("gtk_toggle_button_set_active"), button, active);
  return button;
}
Value toolbarEditing(void) {
  if (!zx_truth(editing)) {
    zx_load("./toolbar.css");
    editing = zx_signal(zx_bool(0));
  }
  return editing;
}
void editToolbar(Value symbolic) {
  draft = zx_signal(orderWithActions(valueOf(zx_call(zx_import("./toolbar-state.c", "toolbarSignal")))));
  symbols = zx_signal(toggle(symbolic));
  set(toolbarEditing(), zx_bool(1));
}
static Value toolName(Value id) {
  Value prefix = zx_call(toolbar("actionPrefix"));
  if (!zx_truth(zx_method(id, "startsWith", prefix)))
    return zx_call(toolbar("toolLabel"), id);
  Value key = zx_method(id, "slice", zx_length(prefix));
  for (int i = 0; i < zx_length(custom); i++) {
    Value action = zx_get(custom, i);
    if (zxv_equal(zx_get(action, "id"), key))
      return zx_get(action, "name");
  }
  return zx("");
}
static void change(Value args) {
  set(draft, zx_call(toolbar("changeTool"), valueOf(draft), zx_get(args, 0),
                     zx_get(args, 1)));
}
static Value moveButton(int index, int step, int disabled, Value name) {
  return zx_element("button",
                    zx_props("aria-label",
                             zx_join("Move ", name, step < 0 ? " up" : " down"),
                             "disabled", zx_bool(disabled), "onClick",
                             zx_bind(change, zx_list(index, step))),
                    zx_list(step < 0 ? "↑" : "↓"));
}
static Value body(void) {
  Value order = valueOf(draft);
  int count = zx_length(order);
  Value rows = zx_list(
      zx_element("h2", zx_props("className", "explorer-modal-title"),
                 zx_list("Configure Toolbar")),
      zx_element(
          "p", zx_props("className", "explorer-modal-note"),
          zx_list("Choose buttons and arrange them from left to right. Custom "
                  "actions for folders run on the current folder.")));
  for (int i = 0; i < count; i++) {
    Value tool = zx_get(order, i), id = zx_get(tool, "id"), name = toolName(id),
          visible = zx_get(tool, "visible");
    Value button = zx_element(
        "button",
        zx_props("className", "explorer-tool-toggle", "aria-pressed", visible,
                 "disabled", zx_bool(zxv_equal(id, zx("Location"))), "onClick",
                 zx_bind(change, zx_list(i, 0))),
        zx_list(zx_join(zx_truth(visible) ? "✓ " : "○ ", name)));
    zx_method(rows, "push",
              zx_element("div", zx_props("className", "explorer-tool-row"),
                         zx_list(button, moveButton(i, -1, i == 0, name),
                                 moveButton(i, 1, i == count - 1, name))));
  }
  return zx_call(zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
                 zx_props("children", rows));
}
static Value symbolic(void) {
  return zx_call(gtk("gtk_toggle_button_get_active"), valueOf(symbols));
}
static void clickSymbols(void) {
  Value next = toggle(symbolic());
  zx_call(gtk("gtk_button_clicked"), next);
  set(symbols, next);
}
static void reset(void) {
  set(draft, orderWithActions(zx_call(toolbar("toolbarDefaults"))));
  set(symbols, toggle(zx_bool(0)));
}
static void save(Value props) {
  zx_call(zx_import("./toolbar-state.c", "saveToolbar"), valueOf(draft));
  zx_call(zx_get(props, "saveIcons"), symbolic());
  zx_call(zx_get(props, "close"));
}
static Value actions(Value props) {
  Value caps = zx_call(desktopCapabilitiesFn());
  Value button = zx_element(
      "button",
      zx_props("disabled", zx_bool(!zx_truth(zx_get(caps, "icons"))),
               "aria-pressed", symbolic(), "onClick", clickSymbols),
      zx_list(zx_truth(symbolic()) ? "✓ " : "",
              zx_call(gtk("gtk_button_get_label"), valueOf(symbols))));
  Value buttons = zx_list(
      button,
      zx_element("button", zx_props("onClick", reset), zx_list("Reset")),
      zx_element("button", zx_props("onClick", zx_get(props, "close")),
                 zx_list("Cancel")),
      zx_element("button", zx_props("onClick", zx_bind(save, props)),
                 zx_list("Save")));
  return zx_call(zx_import("ziran/ui/surfaces.c", "ui_dialog_actions"),
                 zx_props("children", buttons));
}
static Value isOpen(void) { return valueOf(editing); }
static Value label(void) { return zx("Configure Toolbar"); }
static double width(void) { return 440; }
Value ToolbarEditor(Value props) {
  return zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog"),
      zx_props("id", "explorer-edit-toolbar", "open", isOpen, "label", label,
               "width", width, "scrollable", zx_bool(1), "onCancel",
               zx_get(props, "close"), "children",
               zx_list(zx_binding(body, 0), zx_binding(actions, props))));
}
