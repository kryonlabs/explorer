#include "controller.h"
#define codec(name) zx_import("./bindings.c", name)

static Value bindings;
Value bindingSignal(void) {
  if (!zx_truth(bindings))
    bindings = zx_signal(object());
  return bindings;
}
static Value current(void) { return get(bindingSignal(), "value"); }
void saveBindings(Value next) {
  zxv_write_data(str("explorer"), str("shortcuts"),
                 call(codec("encodeBindings"), next));
  set(bindingSignal(), "value", next);
}
void forgetBookmarkShortcut(Value path) {
  Value next = call(codec("withoutBookmark"), current(), path);
  if (zx_truth(next))
    saveBindings(next);
}
