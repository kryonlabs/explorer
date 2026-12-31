#include "controller.h"

static int resident, hidden;
static int visible(int show) {
  return zx_truth(
      get(call(zx_import("ziran/tray/client.c", "tray_window"), zx_bool(show)),
          "ok"));
}
Value withdraw(void) {
  if (!resident || !visible(0))
    return zx_bool(0);
  hidden = 1;
  return zx_bool(1);
}
// Never hide the last window unless the session can still receive --quit.
Value beginResident(void) {
  if (!zx_truth(
          get(call(zx_import("ziran/desktop/desktop", "desktopCapabilities")),
              "windowGroup")) ||
      !zx_truth(get(call(zx_import("ziran/tray/client.c", "tray_capabilities")),
                    "window")) ||
      !zx_truth(get(call(zx_import("ziran/desktop/desktop", "pollWindows"),
                         props("op", "pollWindows")),
                    "ok")))
    return zx_bool(0);
  resident = 1;
  return withdraw();
}
Value sleeping(void) { return zx_bool(hidden); }
void wake(void) {
  if (hidden && visible(1))
    hidden = 0;
}
