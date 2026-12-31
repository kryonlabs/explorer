#include <zx.h>
static Value bindings, handlers;
static Value record(Value tag, Value props, Value children) {
  Value keys = zx_list("onClick", "onPointerDown", "onPointerUp",
                       "onContextMenu", "onKeyDown");
  for (int i = 0; i < zx_length(keys); i++) {
    Value key = zx_get(keys, i), fn = zx_get(props, key);
    if (zx_truth(fn)) {
      zx_set(props, key, zx_length(handlers));
      zx_method(handlers, "push", fn);
    }
  }
  return zx_props("type", tag, "props", props, "children", children);
}
#define labelFor(key)                                                          \
  zx_call(zx_import("../src/sidebar-labels.c", "sidebarLabel"), key)
#define treeImport(module, name) zx_get(bindings, name)
#define appField(module, fn, key) zx_get(bindings, key)
#define treeNode(tag, props, children) record(zx(tag), props, children)
#undef zxv_focus
#undef zxv_bounds
#define zxv_focus(id) zx_call(zx_get(bindings, "focus"), id)
#define zxv_bounds(id) zx_get(zx_get(bindings, "boxes"), id)
#include "../src/tree.c"
Value fixture(Value host, Value input) {
  bindings = host;
  handlers = zx_array();
  rows();
  Value state = zx_get(input, "state");
  if (zx_truth(state)) {
    zx_set(branches, "value", zx_get(state, "rows"));
    visible = zx_get(state, "visible");
    previous = zx_get(state, "previous");
    following = zx_get(state, "following");
    hidden = flag(state, "hidden");
  }
  Value op = zx_get(input, "op"), arg = zx_get(input, "arg"), result;
  if (eq(op, "tickTree"))
    result = tickTree(arg);
  else if (eq(op, "treeTarget"))
    result = treeTarget(num(arg, "x"), num(arg, "y"));
  else {
    result = flag(input, "home") ? HomeTree() : DirectoryTree();
    if (eq(op, "event"))
      result = zx_call(zx_get(handlers, zx_get(input, "index")), arg);
  }
  state = zx_props("rows", rows(), "visible", visible, "previous", previous,
                   "following", following, "hidden", zx_bool(hidden));
  return zx_props("state", state, "result", result);
}
