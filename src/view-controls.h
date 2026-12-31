#include "menu-ui.h"
#define device(name) zx_import("./devices.c", name)
#define gtk(name) zx_import("ziran/gtk3/view.c", name)
#define enabled(signal) zx_truth(read(signal))
#define setValue(signal, val) zx_set(signal, "value", val)
#define field(obj, key) zx_truth(zx_get(obj, key))
static Value pointerPixel(Value event) {
  return zx_call(gtk("gtk3_rectangle"), zx_get(event, "clientX"),
                 zx_get(event, "clientY"), 1, 1);
}
static int hits(Value pixel, Value id) {
  Value box = zxv_bounds(id);
  return zx_truth(box) &&
         zx_truth(zx_call(gtk("gdk_rectangle_intersect"), box, pixel));
}
static Value contextMenu(Value event, int index, Value kind) {
  zx_call(store("openContextMenu"), zx_get(event, "clientX"),
          zx_get(event, "clientY"), index, kind);
  return zx_bool(1);
}
