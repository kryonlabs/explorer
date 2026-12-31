#include <zx.h>
static Value bindings;
#define provider(module, name) zx_get(bindings, name)
#define appField(module, fn, key) zx_get(bindings, key)
#undef zxv_focus_caret
#define zxv_focus_caret(id, caret) zx_call(zx_get(bindings, "focus"), id, caret)
#include "../src/location.c"

// Each fixture call starts a fresh ZX process. Restore the prior edit session.
Value fixture(Value host, Value input) {
  bindings = host;
  initialize();
  Value previous = zx_get(input, "previous");
  if (zx_truth(previous)) {
    snapshot = zx_get(previous, "snapshot");
    zx_set(options, "value", zx_get(previous, "suggestions"));
    zx_set(selection, "value", zx_get(previous, "highlighted"));
  }
  Value op = zx_get(input, "op"), arg = zx_get(input, "arg"),
        result = zxv_undefined();
  if (eq(op, "updateLocation"))
    updateLocation(arg);
  else if (eq(op, "tickLocation"))
    result = tickLocation(arg);
  else if (eq(op, "acceptLocation"))
    acceptLocation(arg);
  else if (eq(op, "clearLocation"))
    clearLocation();
  else if (eq(op, "locationKey"))
    result = locationKey(arg);
  return zx_props("snapshot", snapshot, "suggestions", suggestions(),
                  "highlighted", highlighted(), "result", result);
}
