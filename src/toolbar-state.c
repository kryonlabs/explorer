#include "controller.h"
#define toolbar(name) zx_import("./toolbar.c", name)

static Value order;
Value toolbarSignal(void) {
  if (!zx_truth(order))
    order = zx_signal(call(toolbar("toolbarDefaults")));
  return order;
}
void loadToolbar(void) {
  Value saved = zxv_read_data(str("explorer"), str("toolbar"), str("[]"));
  set(toolbarSignal(), "value", call(toolbar("decodeToolbar"), saved));
}
void saveToolbar(Value next) {
  zxv_write_data(str("explorer"), str("toolbar"),
                 call(toolbar("encodeToolbar"), next));
  set(toolbarSignal(), "value", next);
}
