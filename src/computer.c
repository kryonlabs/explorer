#include "view-controls.h"

// Keep the originating pane with each action, including after changing focus.
static void clicked(Value widget, Value action) {
  Value kind = zx_get(action, "kind"), item = zx_get(action, "item");
  if (eq(kind, "eject") || eq(kind, "unmount")) {
    zx_call(device("deviceAction"), item, kind);
    return;
  }
  zx_call(nav("activatePane"), zx_get(action, "pane"));
  if (eq(kind, "trash"))
    zx_call(store("showTrash"));
  else if (eq(kind, "open"))
    zx_call(device("openDevice"), item, "current");
  else
    zx_call(store("navigateTracked"), item);
}
static Value press(Value event) { return zx_bool(1); }
static Value release(Value action, Value event) {
  int button = number(event, "button");
  if (button == 0)
    zx_call(gtk("gtk_button_clicked"), zx_get(action, "widget"));
  else if (button == 1) {
    zx_call(nav("activatePane"), zx_get(action, "pane"));
    zx_call(device("openDevice"), zx_get(action, "item"),
            enabled(nav("middleWindow")) ? "window" : "tab");
  }
  return zx_bool(1);
}
static Value control(Value pane, Value label, Value kind, Value item,
                     int disabled) {
  Value widget = zx_call(gtk("gtk_button_new_with_label"), label);
  Value action = zx_props("pane", pane, "kind", kind, "item", item);
  zx_call(gtk("gtk_widget_set_sensitive"), widget, zx_bool(!disabled));
  zx_call(gtk("g_signal_connect"), widget, "clicked", zxv_callback(clicked),
          action);
  zx_call(gtk("gtk_widget_show"), widget);
  Value node = zx_call(gtk("gtk3_render_widget"), widget),
        props = zx_get(node, "props");
  // The surrounding storage row owns the button's flex allocation and theme.
  zx_set(props, "style", "");
  if (eq(kind, "open") || eq(kind, "disk"))
    zx_set(props, "className", "explorer-storage-name");
  if (eq(kind, "disk"))
    zx_set(props, "title", item);
  if (eq(kind, "open") && !disabled) {
    zx_set(props, "pointerMiddle", zx_bool(1));
    zx_set(props, "onPointerDown", zxv_callback(press));
    zx_set(props, "onPointerUp",
           zx_bind(release,
                   zx_props("pane", pane, "item", item, "widget", widget)));
  }
  return node;
}
static Value row(Value children) {
  return zx_element("div", zx_props("className", "explorer-storage-row"),
                    children);
}
static Value text(Value value) {
  return zx_element("span", zx_object(), zx_list(value));
}
static Value deviceRow(Value pane, Value d) {
  int pending = enabled(device("deviceBusy"));
  int disabled = !field(d, "path") && !field(d, "uri") &&
                 (!field(d, "canMount") || pending);
  Value location = field(d, "path")
                       ? zx_get(d, "path")
                       : zx(field(d, "mounted") ? "Mounted" : "Not mounted");
  Value cells =
      zx_list(control(pane, zx_get(d, "name"), zx("open"), d, disabled),
              text(location));
  int busy = flag("busy") || pending;
  if (field(d, "canUnmount"))
    push(cells, control(pane, zx("Unmount"), zx("unmount"), d, busy));
  if (field(d, "canEject"))
    push(cells,
         control(pane, zx_call(device("ejectLabel"), d), zx("eject"), d, busy));
  return row(cells);
}
static Value capacity(Value volume) {
  if (!(number(volume, "size") > 0))
    return zx("");
  Value format = zx_import("./model", "formatSize");
  return zx_join(zx_call(format, zx_get(volume, "free")), " free of ",
                 zx_call(format, zx_get(volume, "size")));
}
Value Computer(Value props) {
  Value pane = zx_get(props, "pane"), rows = zx_array(), paths = zx_list("/");
  Value links = zx_list(
      control(pane, zx("Home"), zx("visit"), store("homeDirectory"), 0));
  if (available("hasTrash"))
    push(links, control(pane, zx("Trash"), zx("trash"), zx_null(), 0));
  Value nodes =
      zx_list(zx_element("h2", zx_object(), zx_list("Computer")), row(links),
              zx_element("h3", zx_object(), zx_list("File systems")));
  Value devices = read(device("devices")), volumes = read(device("volumes"));
  for (int i = 0; i < zx_length(devices); i++) {
    Value d = zx_get(devices, i);
    if (field(d, "path"))
      push(paths, zx_get(d, "path"));
    push(rows, deviceRow(pane, d));
  }
  int mounted = zx_length(paths);
  for (int i = 0; i < zx_length(volumes); i++) {
    Value path = zx_get(zx_get(volumes, i), "path");
    if (zx_number(zx_method(paths, "indexOf", path)) < 0)
      push(paths, path);
  }
  for (int i = 0; i < zx_length(paths); i++) {
    if (i > 0 && i < mounted)
      continue;
    Value path = zx_get(paths, i), name = i ? path : zx("File System"),
          details = zx("");
    for (int j = 0; j < zx_length(volumes); j++) {
      Value v = zx_get(volumes, j);
      if (!zxv_equal(zx_get(v, "path"), path))
        continue;
      if (i)
        name = zx_get(v, "name");
      if (number(v, "size") > 0)
        details = capacity(v);
    }
    push(nodes,
         row(zx_list(control(pane, name, zx("disk"), path, 0), text(details))));
  }
  if (zx_length(rows))
    push(nodes, zx_element("h3", zx_object(), zx_list("Devices")));
  for (int i = 0; i < zx_length(rows); i++)
    push(nodes, zx_get(rows, i));
  return zx_element("div",
                    zx_props("className", "explorer-storage", "id",
                             zx_join("explorer-files-", zx_text(pane)),
                             "tabIndex", 0, "aria-label", "Computer"),
                    nodes);
}
