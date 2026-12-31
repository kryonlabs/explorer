#include "controller.h"
#define model(name) zx_import("./column-model.c", name)
#define columns(name) zx_import("./columns.c", name)
#define read(key, initial)                                                     \
  zxv_read_data(str("explorer"), str(key), str(initial))
static Value layout, editing, automatic, fitted;
static Value cellBounds(Value id) { return zxv_bounds(id); }
static void saveLayout(Value rows) {
  zxv_write_data(str("explorer"), str("columns"), zxv_json_stringify(rows));
}
static void saveAutomatic(Value enabled) {
  zxv_write_data(str("explorer"), str("autoColumns"),
                 zx_truth(enabled) ? str("1") : str("0"));
}
static void focusListing(void) {
  call(zx_import("./navigation.c", "focusFiles"));
}
Value columnState(void) {
  if (zx_truth(automatic))
    return automatic;
  layout = zx_signal(call(model("decodeColumns"), read("columns", "[]")));
  editing = zx_signal(num(-1));
  automatic = zx_signal(zx_bool(zxv_equal(read("autoColumns", "0"), str("1"))));
  fitted = zx_signal(listOf(array(), array()));
  call(columns("initializeColumns"),
       props("layout", layout, "editing", editing, "automatic", automatic,
             "fitted", fitted, "folders", listOf(str(""), str("")), "bounds",
             zxv_callback(cellBounds), "columnDefaults",
             model("columnDefaults"), "dragColumns", model("dragColumns"),
             "editColumn", model("editColumn"), "focusFiles",
             zxv_callback(focusListing), "save", zxv_callback(saveLayout),
             "saveAutomatic", zxv_callback(saveAutomatic)));
  return automatic;
}
void configureColumns(void) {
  call(zx_import("./store-core.c", "setViewMode"), str("list"));
  set(editing, "value",
      get(zx_import("./navigation-state", "activePane"), "value"));
}
Value visibleColumns(Value pane, Value available) {
  return call(model("columnLayout"), get(layout, "value"),
              zx_truth(get(automatic, "value"))
                  ? get(get(fitted, "value"), pane)
                  : zxv_null(),
              available);
}
static Value cellText(Value text) { return text; }
Value columnMeasure(Value pane, Value index, Value id, Value text) {
  Value key = call(columns("measureId"), pane, index, id);
  return get(call(zx_import("ziran/ui/measure.c", "ui_text_width"), key,
                  bind(cellText, text)),
             "measurements");
}
