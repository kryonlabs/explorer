#include <zx.h>

#define shortcuts(name) zx_import("./shortcuts.c", name)

Value encodeBindings(Value map) {
  Value next = zx_call(shortcuts("copyBindings"), map, "");
  // The explicit close-window key distinguishes current files from legacy maps.
  zx_set(next, "Ctrl+Q", zx_call(shortcuts("assigned"), map, "Ctrl+Q"));
  return zxv_json_stringify(next);
}

Value decodeBindings(Value commands, Value text, Value actions) {
  Value result = zxv_json_parse_safe(text);
  Value saved = zx_get(result, "value");
  if (!zx_truth(zx_get(result, "ok")) || zxv_value_type(saved) != ZXV_OBJECT)
    saved = zx_object();
  return zx_call(shortcuts("restoreBindings"), commands, saved, actions);
}

Value withoutBookmark(Value map, Value path) {
  Value id = zx_call(shortcuts("bookmarkCommand"), path);
  if (zxv_equal(zx_get(map, id), zxv_undefined())) return zx_null();
  return zx_call(shortcuts("copyBindings"), map, id);
}
