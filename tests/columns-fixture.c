#include <zx.h>
// Retain the bound C callbacks while exposing the control tree to Node.
static Value handlers;
static Value record(Value tag, Value props, Value children) {
  Value keys = zx_list("onClick", "onKeyDown", "onPointerDown", "onPointerMove",
                       "onPointerUp", "onPointerCancel");
  for (int i = 0; i < zx_length(keys); i++) {
    Value key = zx_get(keys, i), fn = zx_get(props, key);
    if (zx_truth(fn)) {
      zx_set(props, key, zx_length(handlers));
      zx_method(handlers, "push", fn);
    }
  }
  return zx_props("type", tag, "props", props, "children", children);
}
#define columnNode(tag, props, children) record(zx(tag), props, children)
#include "../src/columns.c"
Value fixture(Value bindings, Value request) {
  initializeColumns(bindings);
  Value op = zx_get(request, "op"), args = zx_get(request, "args");
  if (zx_equal(op, "fitColumns"))
    return fitColumns(number(args, 0), zx_get(args, 1), number(args, 2),
                      number(args, 3), number(args, 4));
  if (zx_equal(op, "columnLabel"))
    return columnLabel(number(args, 0));
  if (zx_equal(op, "measureId"))
    return measureId(number(args, 0), number(args, 1), number(args, 2));
  handlers = zx_array();
  Value props = zx_get(args, 0), index = zx_get(request, "index");
  Value tree = zx_equal(op, "Divider") ? Divider(props) : ColumnEditor(props);
  if (!zxv_is_number(index))
    return tree;
  return zx_bool(
      zx_truth(zx_call(zx_get(handlers, index), zx_get(request, "event"))));
}
