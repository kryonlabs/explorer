#include "desktop-client.h"
#include "toolbar-tools.h"
#include <zx.h>
#define gtk(name) zx_import("ziran/gtk3/view.c", name)
#define toolbar(name) zx_import("./toolbar.c", name)
#define valueOf(signal) zx_get(signal, "value")
#define set(signal, value) zx_set(signal, "value", value)

static Value editing, order, symbols, custom, selected;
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
  selected = zx_signal(0);
  order = zx_signal(orderWithActions(
      valueOf(zx_call(zx_import("./toolbar-state.c", "toolbarSignal")))));
  symbols = zx_signal(toggle(symbolic));
  set(toolbarEditing(), zx_bool(1));
  zxv_focus(zx("explorer-tool-0"));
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
static int indexNow(void) { return zx_number(valueOf(selected)); }
static Value rowId(int i) { return zx_join("explorer-tool-", zx_text(i)); }
static void selectTool(double i) {
  set(selected, zx(i));
  zxv_focus(rowId(i));
}
static void apply(Value next) {
  set(order, next);
  zx_call(zx_import("./toolbar-state.c", "saveToolbar"), next);
}
static void move(double step) {
  int i = indexNow(), dest = i + step;
  if (dest < 0 || dest >= zx_length(valueOf(order)))
    return;
  apply(zx_call(toolbar("changeTool"), valueOf(order), i, step));
  set(selected, zx(dest));
}
static void toggleTool(double i) {
  selectTool(i);
  move(0);
}
static void resetOrder(void) {
  // Default Order changes positions only. Keep the user's visibility choices.
  Value next = orderWithActions(zx_call(toolbar("toolbarDefaults"))),
        old = valueOf(order);
  for (int i = 0; i < zx_length(next); i++) {
    Value id = zx_get(zx_get(next, i), "id");
    for (int j = 0; j < zx_length(old); j++) {
      Value item = zx_get(old, j);
      if (zxv_equal(zx_get(item, "id"), id)) {
        zx_set(next, i, item);
        break;
      }
    }
  }
  Value active = zx_get(zx_get(old, indexNow()), "id");
  for (int i = 0; i < zx_length(next); i++)
    if (zxv_equal(zx_get(zx_get(next, i), "id"), active))
      set(selected, zx(i));
  apply(next);
}
static Value rowKey(double index, Value event) {
  Value key = zx_get(event, "key");
  int last = zx_length(valueOf(order)) - 1, i = index;
  if (zx_equal(key, "Home"))
    i = 0;
  else if (zx_equal(key, "End"))
    i = last;
  else if (zx_equal(key, "ArrowUp"))
    i--;
  else if (zx_equal(key, "ArrowDown"))
    i++;
  else if (zx_equal(key, " "))
    toggleTool(i);
  else
    return zx_bool(0);
  if (i >= 0 && i <= last)
    selectTool(i);
  return zx_bool(1);
}
static Value symbolic(void) {
  return zx_call(gtk("gtk_toggle_button_get_active"), valueOf(symbols));
}
static void clickSymbols(Value props) {
  Value next = toggle(symbolic());
  zx_call(gtk("gtk_button_clicked"), next);
  set(symbols, next);
  zx_call(zx_get(props, "saveIcons"), symbolic());
}
static Value box(Value checked) {
  return zx_element(
      "span",
      zx_props("className",
               zx_truth(checked) ? "tool-check checked" : "tool-check",
               "aria-hidden", "true"),
      zx_list(zx_truth(checked) ? "✓" : ""));
}
static Value row(int i, Value item) {
  Value id = zx_get(item, "id"), visible = zx_get(item, "visible"),
        name = toolName(id);
  int active = i == indexNow();
  Value check =
      zx_element("button",
                 zx_props("className", "tool-visibility", "aria-label",
                          zx_join("Show ", name), "aria-pressed", visible,
                          "tabIndex", -1, "onClick", zx_bind(toggleTool, i)),
                 zx_list(box(visible)));
  if (zx_equal(id, "Menu"))
    check = zx_element("span", zx_props("className", "tool-visibility"),
                       zx_array());
  const Tool *tool = findTool(id);
  Value icon = tool                            ? zx(tool->icon)
               : zx_equal(id, "View switcher") ? zx("view-grid")
                                               : zx("");
  for (int j = 0; j < zx_length(custom); j++) {
    Value action = zx_get(custom, j);
    if (zxv_equal(id, zx_join(zx_call(toolbar("actionPrefix")),
                              zx_get(action, "id"))))
      icon = zx_get(action, "icon");
  }
  Value image = zx_truth(icon)
                    ? zx_call(zx_import("./sidebar-icon.c", "themePicture"),
                              icon, 16, symbolic())
                    : zx_null();
  Value label = zx_element(
      "button",
      zx_props("id", rowId(i), "className", "tool-label", "tabIndex",
               active ? 0 : -1, "onClick", zx_bind(selectTool, i), "onKeyDown",
               zx_bind(rowKey, i)),
      zx_list(zx_element("span", zx_props("className", "tool-picture"),
                         zx_list(image)),
              name));
  return zx_element(
      "div",
      zx_props("className",
               active ? "explorer-tool-row active" : "explorer-tool-row",
               "role", "option", "aria-selected", zx_bool(active)),
      zx_list(check, label));
}
static Value body(Value props) {
  Value items = valueOf(order), rows = zx_array();
  int count = zx_length(items);
  for (int i = 0; i < count; i++)
    zx_method(rows, "push", row(i, zx_get(items, i)));
  Value list = zx_element("div",
                          zx_props("className", "tool-list", "role", "listbox",
                                   "aria-label", "Toolbar items"),
                          rows);
  Value caps = zx_call(desktopCapabilitiesFn());
  Value buttons =
      zx_list(zx_element("button",
                         zx_props("disabled", zx_bool(!indexNow()), "onClick",
                                  zx_bind(move, -1)),
                         zx_list("⌃ Move Up")),
              zx_element("button",
                         zx_props("disabled", zx_bool(indexNow() == count - 1),
                                  "onClick", zx_bind(move, 1)),
                         zx_list("⌄ Move Down")),
              zx_element("button", zx_props("onClick", resetOrder),
                         zx_list("Default Order")),
              zx_element("div", zx_props("style", "flex:1"), zx_array()),
              zx_element("button",
                         zx_props("className", "tool-symbols", "disabled",
                                  zx_bool(!zx_truth(zx_get(caps, "icons"))),
                                  "aria-pressed", symbolic(), "onClick",
                                  zx_bind(clickSymbols, props)),
                         zx_list(box(symbolic()), "Symbolic Icons")));
  Value controls =
      zx_element("div", zx_props("className", "tool-controls"), buttons);
  return zx_element("div", zx_props("className", "tool-layout"),
                    zx_list(list, controls));
}
static void help(Value props) {
  zx_call(zx_get(props, "close"));
  zx_call(zx_import("./help.c", "openHelp"));
}
static Value isOpen(void) { return valueOf(editing); }
static Value label(void) { return zx("Configure the Toolbar"); }
static double width(void) { return 450; }
Value ToolbarEditor(Value props) {
  Value note = zx_element(
      "div", zx_props("className", "tool-note"),
      zx_list("Configure the order and visibility of toolbar items.\nNote that "
              "toolbar items are always executed for the current directory."));
  Value actions = zx_element(
      "div", zx_props("className", "tool-footer"),
      zx_list(zx_element("button", zx_props("onClick", zx_bind(help, props)),
                         zx_list("Help")),
              zx_element("button", zx_props("onClick", zx_get(props, "close")),
                         zx_list("Close"))));
  return zx_call(zx_import("ziran/ui/surfaces.c", "ui_dialog"),
                 zx_props("id", "explorer-edit-toolbar", "open", isOpen,
                          "label", label, "width", width, "scrollable",
                          zx_bool(1), "onCancel", zx_get(props, "close"),
                          "children",
                          zx_list(note, zx_binding(body, props), actions)));
}
