#include <zx.h>
static Value host;
#define windowLabel(key)                                                       \
  zx_call(zx_import("../src/sidebar-labels.c", "sidebarLabel"), key)
#define binding(module, name) zx_get(host, name)
#define desktopOperation(name) binding("ziran/desktop/client.c", name)
#define desktopCapabilitiesFn() desktopOperation("desktopCapabilities")
#define appField(module, fn, key) zx_get(host, key)
#include "../src/windows.c"

// Carry the window's private state between invocations of the Node fixture.
Value fixture(Value provider, Value input) {
  host = provider;
  Value saved = zx_get(input, "saved"), op = zx_get(input, "op"),
        args = zx_get(input, "args");
  if (zx_truth(saved)) {
    enabled = zx_number(zx_get(saved, "enabled"));
    last = zx_number(zx_get(saved, "last"));
    started = zx_number(zx_get(saved, "started"));
    initialLayout = zx_get(saved, "initialLayout");
    lastDirectory = zx_get(saved, "lastDirectory");
    lastLayout = zx_get(saved, "lastLayout");
  }
  directoryListener = zx_get(host, "directory");
  tabsListener = zx_get(host, "tabs");
  Value result = zxv_undefined();
  if (zx_equal(op, "onDirectoryChanged"))
    onDirectoryChanged(directoryListener);
  else if (zx_equal(op, "onLocalTabsChanged"))
    onLocalTabsChanged(tabsListener);
  else if (zx_equal(op, "explorerTitle"))
    result = explorerTitle();
  else if (zx_equal(op, "mayCloseWindow"))
    result = mayCloseWindow();
  else if (zx_equal(op, "confirmWindowClose"))
    confirmWindowClose();
  else if (zx_equal(op, "closeWindows"))
    closeWindows(zx_get(args, 0), zx_get(args, 1));
  else if (zx_equal(op, "restoreLocalTabs"))
    restoreLocalTabs(zx_get(args, 0), zx_number(zx_get(args, 1)),
                     zx_number(zx_get(args, 2)), zx_number(zx_get(args, 3)),
                     zx_number(zx_get(args, 4)));
  else if (zx_equal(op, "startLocalTabs"))
    result = startLocalTabs();
  else if (zx_equal(op, "tickWindows"))
    result = tickWindows(zx_number(zx_get(args, 0)));
  return zx_props("result", result, "saved",
                  zx_props("enabled", enabled, "last", last, "started", started,
                           "initialLayout", initialLayout, "lastDirectory",
                           lastDirectory, "lastLayout", lastLayout));
}
