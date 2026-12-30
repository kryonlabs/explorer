#include <zx.h>
// Serialize the actual C controls and replay one callback on a fresh render.
static Value handlers;
static Value record(Value tag, Value props, Value children) {
  Value keys = zx_list("onInput", "onClick", "onKeyDown", "onCancel");
  for (int i = 0; i < zx_length(keys); i++) {
    Value key = zx_get(keys, i), fn = zx_get(props, key);
    if (zx_truth(fn)) {
      zx_set(props, key, zx_length(handlers));
      zx_method(handlers, "push", fn);
    }
  }
  return zx_props("type", tag, "props", props, "children", children);
}
#define node(t, p, c) record(zx(t), p, c)
static Value surfaceNode(Value name, Value props) {
  Value attrs = zx_object();
  if (zx_truth(zx_get(props, "onCancel")))
    zx_set(attrs, "onCancel", zx_get(props, "onCancel"));
  return record(name, attrs, zx_get(props, "children"));
}
#define surface(t, p) surfaceNode(zx(t), p)
#include "../src/bulk.c"
Value fixture(Value bindings, Value request) {
  handlers = zx_array();
  Value tree = yes(G(bindings, "state"), "picker") ? pickerView(bindings)
                                                   : batchView(bindings);
  Value index = G(request, "index");
  if (zxv_is_number(index)) {
    Value result = zx_call(G(handlers, index), G(request, "event"));
    return zx_bool(zx_truth(result));
  }
  return tree;
}
