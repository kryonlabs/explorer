#include <math.h>
#include <zx.h>

#define gdk(key) zx_import("ziran/gtk3/gdk.c", key)
#define field(o, key) zx_get(o, key)
#define yes(o, key) zxv_equal(field(o, key), zx_bool(1))

// Reject corrupt saved dimensions, including numbers encoded as strings.
static int valid(Value size) {
  if (zxv_value_type(size) != ZXV_OBJECT)
    return 0;
  Value w = field(size, "width"), h = field(size, "height");
  if (!zxv_is_number(w) || !zxv_is_number(h))
    return 0;
  Value hints = zx_props("min_width", 320, "min_height", 240, "max_width",
                         16384, "max_height", 16384);
  int flags = (int)zx_number(gdk("GDK_HINT_MIN_SIZE")) |
              (int)zx_number(gdk("GDK_HINT_MAX_SIZE"));
  Value result = zx_call(gdk("gdk_window_constrain_size"), hints, flags, w, h);
  return zxv_equal(w, field(result, "width")) &&
         zxv_equal(h, field(result, "height"));
}

Value restoreSize(Value saved, Value bulk) {
  int remember = zx_truth(bulk) || zxv_value_type(saved) != ZXV_OBJECT ||
                 !zxv_equal(field(saved, "remember"), zx_bool(0));
  int use = remember && valid(saved);
  int renamer = zx_truth(bulk);
  return zx_props(
      "width", use ? field(saved, "width") : zx(renamer ? 960 : 640), "height",
      use ? field(saved, "height") : zx(renamer ? 640 : 480), "remember",
      zx_bool(remember), "maximized", zx_bool(use && yes(saved, "maximized")));
}

// A resize may precede the WM's maximized flag. Keep the last settled size
// until we can distinguish this transition from a manual resize.
Value resizeWindow(Value state, Value size, double time, Value closing) {
  Value current = field(state, "current");
  int maximized = yes(size, "maximized");
  int transition = maximized != yes(current, "maximized");
  int resize = !maximized &&
               (!zxv_equal(field(size, "width"), field(current, "width")) ||
                !zxv_equal(field(size, "height"), field(current, "height"))) &&
               valid(size);
  if (transition || resize) {
    Value source = resize ? size : maximized ? field(state, "normal") : current;
    current = zx_props("width", field(source, "width"), "height",
                       field(source, "height"), "maximized", zx_bool(maximized),
                       "remember", zx_bool(1));
    zx_set(state, "current", current);
    zx_set(state, "changed", time);
    zx_set(state, "pending", zx_bool(1));
  }
  if (yes(state, "pending") &&
      (zx_truth(closing) || time - zx_number(field(state, "changed")) >= 400)) {
    zx_set(state, "normal", current);
    zx_set(state, "pending", zx_bool(0));
    zx_set(state, "save", zx_bool(1));
  } else if (yes(state, "save")) {
    zx_set(state, "save", zx_bool(0));
  }
  return state;
}

double restoredSidebar(double width) {
  return width >= 112 && width <= 640 ? floor(width) : 170;
}

double sidebarLimit(double width) { return fmin(640, floor(width * .45)); }
