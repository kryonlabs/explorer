#include <zx.h>

static Value title(void) {
  return zx_call(zx_import("./src/windows.c", "explorerTitle"));
}

static Value icon(void) {
  return zx_call(zx_import("./src/artwork.c", "windowIcon"));
}

Value zx_view(void) {
  Value app = zx_import("./src/app.c", "App");
  zx_load("./explorer.css");
  Value size =
      zx_call(zx_import("./src/geometry.c", "geometryValue"), "initialWindow");
  // Creating bindings reads the title and icon immediately. Initialize their
  // controllers first.
  Value content = zx_call(app);
  return zx_element(
      "window",
      zx_props("title", zx_binding(title, 0), "windowIcon", zx_binding(icon, 0),
               "onCloseRequest", zx_import("./src/windows.c", "mayCloseWindow"),
               "severalWindows", zx_bool(1), "maximized",
               zx_bool(zxv_truth(zx_get(size, "maximized"))), "w",
               zx_get(size, "width"), "h", zx_get(size, "height")),
      zx_list(content));
}
