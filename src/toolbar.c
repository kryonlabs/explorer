#include <zx.h>

#define same(a, b) zxv_equal(a, zx(b))
static Value tool(Value id, int visible) {
  return zx_props("id", id, "visible", zx_bool(visible));
}
static void append(Value order, Value names, int visible) {
  for (int i = 0; i < zx_length(names); i++)
    zx_method(order, "push", tool(zx_get(names, i), visible));
}
// Toolbar IDs are persisted independently of their visible labels.
Value toolLabel(Value id) {
  if (same(id, "Location"))
    return zx("Location Bar");
  if (same(id, "View switcher"))
    return zx("View Switcher");
  if (same(id, "Up"))
    return zx("Open Parent");
  if (same(id, "New tab"))
    return zx("New Tab");
  if (same(id, "New window"))
    return zx("New Window");
  if (same(id, "New folder"))
    return zx("Create Folder");
  if (same(id, "Split view"))
    return zx("Split View");
  if (same(id, "Zoom out"))
    return zx("Zoom Out");
  if (same(id, "Zoom in"))
    return zx("Zoom In");
  if (same(id, "Normal size"))
    return zx("Normal Size");
  if (same(id, "Icons"))
    return zx("Icon View");
  if (same(id, "Detailed list"))
    return zx("List View");
  if (same(id, "Compact"))
    return zx("Compact View");
  if (same(id, "Hidden files"))
    return zx("Show Hidden Files");
  if (same(id, "Search"))
    return zx("Search for Files");
  if (same(id, "Terminal"))
    return zx("Open Terminal Here");
  return id;
}
Value toolbarDefaults(void) {
  Value order = zx_array();
  append(order, zx_list("Menu"), 0);
  append(order, zx_list("Back", "Forward", "Up", "Home"), 1);
  append(order,
         zx_list("New tab", "New window", "Split view", "Undo", "Redo",
                 "Zoom out", "Zoom in", "Normal size", "Icons", "Detailed list",
                 "Compact", "View switcher"),
         0);
  append(order, zx_list("Location"), 1);
  append(order, zx_list("Reload"), 0);
  append(order, zx_list("Search"), 1);
  append(order, zx_list("New folder", "Hidden files", "Trash", "Terminal"), 0);
  return order;
}
Value actionPrefix(void) { return zx("action:"); }
static int custom(Value id) {
  return zx_truth(zx_method(id, "startsWith", actionPrefix()));
}
static int contains(Value order, Value id) {
  for (int i = 0; i < zx_length(order); i++)
    if (zxv_equal(zx_get(zx_get(order, i), "id"), id))
      return 1;
  return 0;
}
Value encodeToolbar(Value order) { return zxv_json_stringify(order); }
Value decodeToolbar(Value text) {
  Value parsed = zxv_json_parse_safe(text), saved = zx_get(parsed, "value"),
        defaults = toolbarDefaults(), order = zx_array();
  if (!zx_truth(zx_get(parsed, "ok")) || !zxv_is_array(saved))
    return defaults;
  // Preserve the first valid entry for each tool and append newly added
  // defaults.
  for (int i = 0; i < zx_length(saved); i++) {
    Value item = zx_get(saved, i);
    if (zxv_value_type(item) != ZXV_OBJECT)
      continue;
    Value id = zx_get(item, "id"), visible = zx_get(item, "visible");
    if (!zxv_is_string(id) ||
        (!zxv_equal(visible, zx_bool(1)) && !zxv_equal(visible, zx_bool(0))) ||
        (!custom(id) && !contains(defaults, id)) || contains(order, id))
      continue;
    zx_method(order, "push", tool(id, zx_truth(visible)));
  }
  for (int i = 0; i < zx_length(defaults); i++) {
    Value item = zx_get(defaults, i);
    if (!contains(order, zx_get(item, "id")))
      zx_method(order, "push", item);
  }
  return order;
}
Value withActions(Value order, Value ids) {
  Value next = zx_array();
  int length = zx_length(actionPrefix());
  for (int i = 0; i < zx_length(order); i++) {
    Value item = zx_get(order, i), id = zx_get(item, "id");
    if (!custom(id) ||
        zx_number(zx_method(ids, "indexOf", zx_method(id, "slice", length))) >=
            0)
      zx_method(next, "push", item);
  }
  for (int i = 0; i < zx_length(ids); i++) {
    Value id = zx_join(actionPrefix(), zx_get(ids, i));
    if (!contains(next, id))
      zx_method(next, "push", tool(id, 0));
  }
  return next;
}
Value changeTool(Value order, int index, int step) {
  int dest = index + step, count = zx_length(order);
  if (index < 0 || index >= count || dest < 0 || dest >= count)
    return order;
  Value next = zx_method(order, "slice", 0), item = zx_get(order, index);
  if (!step && same(zx_get(item, "id"), "Menu"))
    return order;
  if (!step)
    zx_set(next, index,
           tool(zx_get(item, "id"), !zx_truth(zx_get(item, "visible"))));
  else {
    zx_set(next, index, zx_get(order, dest));
    zx_set(next, dest, item);
  }
  return next;
}
