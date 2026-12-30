#include <zx.h>

// Capture element props at the renderer boundary. A click rebuilds the tree
// against the current signals and invokes the original C callback by position.
static Value handlers;
static Value recordNode(Value tag, Value props, Value children) {
  Value keys = zx_list("onClick", "onInput");
  for (int i = 0; i < 2; i++) {
    Value key = zx_get(keys, i), handler = zx_get(props, key);
    if (zx_truth(handler)) {
      zx_set(props, key, zx_length(handlers));
      zx_method(handlers, "push", handler);
    }
  }
  return zx_props("type", tag, "props", props, "children", children);
}
#define prefNode(tag, props, children) recordNode(zx(tag), props, children)
#define surface(name, props)                                                   \
  recordNode(zx(name), zx_object(), zx_get(props, "children"))
#include "../src/preferences.c"

Value fixture(Value bindings, Value input) {
  provider = bindings;
  initialized = 1;
  settings = host("settings");
  history = zx_get(input, "history");
  Value op = zx_get(input, "op"), result = zx_null();
  if (eq(op, "initializePreferences"))
    initializePreferences(provider, zx_get(input, "text"),
                          zx_number(zx_get(input, "ratio")));
  else if (eq(op, "encodePreferences"))
    result = encodePreferences();
  else if (eq(op, "tickPreferences"))
    result = tickPreferences();
  else if (eq(op, "hasFolderSettings"))
    result = hasFolderSettings();
  else if (eq(op, "clearFolderSettings"))
    clearFolderSettings();
  else if (eq(op, "toggleExpandable"))
    toggleExpandable();
  else if (eq(op, "toggleHighlights"))
    toggleHighlights();
  else if (eq(op, "openPreferences"))
    openPreferences();
  else if (eq(op, "openShortcuts"))
    openShortcuts();
  else if (eq(op, "openToolbar"))
    openToolbar();
  else if (eq(op, "openActions"))
    openActions();
  else {
    handlers = zx_array();
    result = Preferences();
    if (eq(op, "event")) {
      zx_call(zx_get(handlers, zx_get(input, "index")), zx_get(input, "value"));
      result = zx_null();
    }
  }
  return zx_props("result", result, "history", history);
}
