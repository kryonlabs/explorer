#include <zx.h>

static Value title(void) {
  return zx_call(zx_import("./src/windows", "explorerTitle"));
}

Value zx_view(void) {
  Value app = zx_import("./src/app.c", "App");
  zx_load("./explorer.css");
  Value size = zx_import("./src/geometry", "initialWindow");
  return zx_element(
      "window",
      zx_props("title", zx_binding(title, 0), "windowIcon",
               zx_call(zx_import("./src/artwork", "windowIcon")),
               "onCloseRequest", zx_import("./src/windows", "mayCloseWindow"),
               "maximized", zx_bool(zxv_truth(zx_get(size, "maximized"))), "w",
               zx_get(size, "width"), "h", zx_get(size, "height")),
      zx_list(zx_call(app)));
}
