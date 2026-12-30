#include <math.h>
#include <zx.h>

#ifndef columnNode
#define columnNode(tag, props, children) zx_element(tag, props, children)
#endif
#define gtk(name) zx_import("ziran/gtk3/view.c", name)
#define number(obj, key) zx_number(zx_get(obj, key))
#define field(obj, key) zx_truth(zx_get(obj, key))
#define host(key) zx_get(provider, key)
#define read(key) zx_get(host(key), "value")
#define write(key, v) zx_set(host(key), "value", v)
#define push(list, v) zx_method(list, "push", v)
static Value provider;
void initializeColumns(Value bindings) { provider = bindings; }
static Value labels(void) {
  return zx_list("Name", "Size", "Type", "Modified", "Extension", "Permissions",
                 "Size in bytes", "Location", "Original path", "Owner", "Group",
                 "Accessed", "Changed", "Links", "Deleted", "Created");
}
Value columnLabel(int id) { return zx_get(labels(), id); }
Value measureId(int pane, int index, int id) {
  return zx_join("explorer-width-", zx_text(pane), "-", zx_text(index), "-",
                 zx_text(id));
}

// Only measure mounted rows. Each pane retains its widest cells until the tab,
// folder or zoom changes, even when a narrower page scrolls into view.
Value fitColumns(int pane, Value tab, int first, int end, int icon) {
  if (!zx_truth(read("automatic")) ||
      !zx_equal(zx_get(tab, "viewMode"), "list"))
    return zx_bool(0);
  Value folder = zx_join(zx_text(zx_get(tab, "id")), ":",
                         zx_text(zx_get(tab, "zoom")), ":", zx_get(tab, "cwd"));
  Value folders = host("folders"), fitted = read("fitted"),
        rows = read("layout"), names = labels(),
        entries = zx_get(tab, "entries");
  int changed = !zxv_equal(zx_get(folders, pane), folder);
  Value widths =
      changed ? zx_array() : zx_method(zx_get(fitted, pane), "slice", 0);
  zx_set(folders, pane, folder);
  for (int c = 0; c < zx_length(rows); c++) {
    Value row = zx_get(rows, c);
    if (!field(row, "visible"))
      continue;
    int id = number(row, "id");
    Value old = zx_get(widths, id);
    double width = fmax(zx_truth(old) ? zx_number(old) : 0,
                        36 + 8 * zx_length(zx_get(names, id)));
    for (int i = first; i < end; i++) {
      Value box = zx_call(host("bounds"), measureId(pane, i, id));
      if (!zx_truth(box))
        continue;
      double padding = 18;
      if (id == 0) {
        Value entry = zx_get(entries, i);
        double depth = zx_truth(entry) && field(entry, "depth")
                           ? number(entry, "depth")
                           : 0;
        padding = icon + 48 + 16 * depth;
      }
      width = fmax(width, ceil(number(box, "width")) + padding);
    }
    if (!zxv_equal(old, zx(width))) {
      zx_set(widths, id, width);
      changed = 1;
    }
  }
  if (changed) {
    Value next = zx_method(fitted, "slice", 0);
    zx_set(next, pane, widths);
    write("fitted", next);
  }
  return zx_bool(changed);
}
static void save(Value rows) {
  write("layout", rows);
  zx_call(host("save"), rows);
}
static void setAutomatic(int enabled) {
  write("automatic", zx_bool(enabled));
  write("fitted", zx_list(zx_array(), zx_array()));
  zx_call(host("saveAutomatic"), zx_bool(enabled));
}
static void automatic(void) { setAutomatic(!zx_truth(read("automatic"))); }
static void resetColumns(void) {
  setAutomatic(0);
  save(zx_call(host("columnDefaults")));
}
static void closeEditor(void) {
  write("editing", -1);
  zx_call(host("focusFiles"));
}
static Value editorKey(Value event) {
  if (!zx_equal(zx_get(event, "key"), "Escape"))
    return zx_bool(0);
  closeEditor();
  return zx_bool(1);
}
static void change(Value edit) {
  Value rows = read("layout"),
        next = zx_call(host("editColumn"), rows, zx_get(edit, 0),
                       zx_get(edit, 1), zx_get(edit, 2));
  if (!zxv_equal(rows, next))
    save(next);
}
#define edit(i, move, resize) zx_bind(change, zx_list(i, move, resize))
static Value control(Value title, Value label, int disabled, Value action) {
  return columnNode("button",
                    zx_props("aria-label", title, "disabled", zx_bool(disabled),
                             "onClick", action),
                    zx_list(label));
}
static Value option(Value rows, int i, int fit, Value names) {
  Value row = zx_get(rows, i);
  int id = number(row, "id");
  double width = number(row, "width");
  Value column = zx_call(gtk("gtk_tree_view_column_new"));
  zx_call(gtk("gtk_tree_view_column_set_title"), column, zx_get(names, id));
  zx_call(gtk("gtk_tree_view_column_set_visible"), column,
          zx_get(row, "visible"));
  Value label = zx_call(gtk("gtk_tree_view_column_get_title"), column),
        visible = zx_call(gtk("gtk_tree_view_column_get_visible"), column);
  zx_call(gtk("gtk_tree_view_column_set_resizable"), column,
          zx_bool(!fit && zx_truth(visible)));
  int fixed =
      !zx_truth(zx_call(gtk("gtk_tree_view_column_get_resizable"), column));
  Value toggle =
      columnNode("button",
                 zx_props("className", "explorer-column-toggle", "disabled",
                          zx_bool(id == 0), "aria-pressed", visible, "onClick",
                          edit(i, 0, 0)),
                 zx_list(zx_truth(visible) ? "✓ " : "  ", label));
  return columnNode("div", zx_props("className", "explorer-column-option"),
                    zx_list(toggle,
                            control(zx_join("Move ", label, " left"), zx("↑"),
                                    i == 0, edit(i, -1, 0)),
                            control(zx_join("Move ", label, " right"), zx("↓"),
                                    i == zx_length(rows) - 1, edit(i, 1, 0)),
                            control(zx_join("Narrow ", label), zx("−"),
                                    fixed || width <= 6, edit(i, 0, -2)),
                            control(zx_join("Widen ", label), zx("+"),
                                    fixed || width >= 80, edit(i, 0, 2))));
}
Value ColumnEditor(Value props) {
  int open = zxv_equal(read("editing"), zx_get(props, "pane")),
      fit = zx_truth(read("automatic"));
  Value header = columnNode(
      "div", zx_props("className", "explorer-column-option"),
      zx_list(columnNode("span",
                         zx_props("className", "explorer-column-toggle"),
                         zx_list("Columns")),
              columnNode("button", zx_props("onClick", zx(resetColumns)),
                         zx_list("Reset")),
              columnNode("button", zx_props("onClick", zx(closeEditor)),
                         zx_list("Done"))));
  Value children = zx_list(
      header,
      columnNode(
          "button",
          zx_props("aria-pressed", zx_bool(fit), "onClick", zx(automatic)),
          zx_list(fit ? "✓ " : "", "Automatically expand columns as needed")));
  if (open) {
    Value rows = read("layout"), names = labels();
    for (int i = 0; i < zx_length(rows); i++)
      push(children, option(rows, i, fit, names));
  }
  return columnNode("div",
                    zx_props("className", "explorer-column-editor", "when",
                             zx_bool(open), "onKeyDown",
                             zxv_callback(editorKey)),
                    children);
}

// Keep the press-time weights throughout the drag. A rerender may replace the
// divider, so the gesture belongs to the layout rather than the element.
static Value press(Value props, Value event) {
  if (number(event, "button") != 0 || zx_truth(read("automatic")))
    return zx_bool(0);
  Value rows = read("layout");
  int left = -1, right = -1;
  for (int i = 0; i < zx_length(rows); i++) {
    Value row = zx_get(rows, i);
    if (!field(row, "visible"))
      continue;
    if (number(row, "id") == number(props, "id"))
      left = i;
    else if (number(row, "id") == number(props, "rightId"))
      right = i;
  }
  Value area = zx_call(host("bounds"), zx_join("explorer-files-",
                                               zx_text(zx_get(props, "pane"))));
  double inset = number(props, "inset"), percent = number(props, "percent");
  if (left < 0 || right < 0 || !zx_truth(area) ||
      number(area, "width") <= inset || percent <= 0)
    return zx_bool(0);
  double scale = number(zx_get(rows, left), "width") * 100 /
                 (percent * (number(area, "width") - inset));
  zx_set(provider, "drag",
         zx_props("rows", rows, "left", left, "right", right, "start",
                  zx_get(event, "clientX"), "scale", scale));
  return zx_bool(1);
}
static Value moveDivider(Value event) {
  Value drag = host("drag");
  if (!zx_truth(drag))
    return zx_bool(0);
  int left = number(drag, "left");
  double distance = (number(event, "clientX") - number(drag, "start")) *
                    number(drag, "scale");
  Value next = zx_call(host("dragColumns"), zx_get(drag, "rows"), left,
                       zx_get(drag, "right"), distance);
  if (number(zx_get(read("layout"), left), "width") !=
      number(zx_get(next, left), "width"))
    write("layout", next);
  return zx_bool(1);
}
static Value release(Value event) {
  if (!zx_truth(moveDivider(event)))
    return zx_bool(0);
  Value drag = host("drag"), rows = read("layout");
  int left = number(drag, "left");
  if (number(zx_get(rows, left), "width") !=
      number(zx_get(zx_get(drag, "rows"), left), "width"))
    zx_call(host("save"), rows);
  zx_set(provider, "drag", zx_null());
  return zx_bool(1);
}
static void cancel(void) {
  Value drag = host("drag");
  if (zx_truth(drag))
    write("layout", zx_get(drag, "rows"));
  zx_set(provider, "drag", zx_null());
}
Value Divider(Value props) {
  Value label = zx_join("Resize ", columnLabel(number(props, "id")));
  return columnNode(
      "div",
      zx_props("className", "explorer-column-divider", "role", "separator",
               "aria-orientation", "vertical", "aria-label", label, "title",
               label, "onPointerDown", zx_bind(press, props), "onPointerMove",
               zxv_callback(moveDivider), "onPointerUp", zxv_callback(release),
               "onPointerCancel", zx(cancel)),
      zx_array());
}
