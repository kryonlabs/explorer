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
static Value services;
#define provider(module, name) zx_get(services, name)
#define appField(module, fn, key) zx_get(services, key)
#define lastRenamer() zx_call(zx_get(services, "lastRenamer"))
#define saveRenamer(mode) zx_call(zx_get(services, "saveRenamer"), mode)
#include "../src/bulk.c"

// Restore controller state between subprocess calls, including an open picker.
static Value controller(Value request) {
  Value prev = G(request, "previous"), op = G(request, "op"),
        arg = G(request, "arg");
  bulkSignal();
  if (zx_truth(prev)) {
    batch = G(prev, "batch");
    picker = G(prev, "picker");
    listing = G(prev, "listing");
    S(opened, "value", G(prev, "open"));
  }
  Value result = zxv_undefined();
  if (eq(op, "openBulkRenamer"))
    openBulkRenamer(arg, G(request, "server"));
  else if (eq(op, "chooseFiles"))
    chooseFiles(arg);
  else if (eq(op, "closePicker"))
    closePicker();
  else if (eq(op, "bulkKey"))
    result = bulkKey(arg);
  else if (eq(op, "addBatchPaths"))
    addBatchPaths(arg);
  else {
    result = eq(op, "BulkPicker") ? BulkPicker(services) : BulkRenamer();
    Value index = G(request, "index");
    if (zxv_is_number(index))
      result = zx_call(G(handlers, index), G(request, "event"));
  }
  return zx_props("open", isOpen(), "batch", batch, "picker", picker, "listing",
                  listing, "result", result);
}
Value fixture(Value bindings, Value request) {
  handlers = zx_array();
  services = bindings;
  if (yes(request, "op"))
    return controller(request);
  Value tree = yes(G(bindings, "state"), "picker") ? pickerView(bindings)
                                                   : batchView(bindings);
  Value index = G(request, "index");
  if (zxv_is_number(index)) {
    Value result = zx_call(G(handlers, index), G(request, "event"));
    return zx_bool(zx_truth(result));
  }
  return tree;
}
