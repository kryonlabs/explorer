#include <zx.h>
static Value host;
#define deviceLabel(key)                                                       \
  zx_call(zx_import("../src/sidebar-labels.c", "sidebarLabel"), key)
#define binding(module, name) zx_get(host, name)
#define desktopOperation(name) binding("ziran/desktop/client.c", name)
#define desktopCapabilitiesFn() desktopOperation("desktopCapabilities")
#define appField(module, fn, key) zx_get(host, key)
#include "../src/devices.c"

// Keep private controller state between calls from the Node workflow tests.
Value fixture(Value provider, Value input) {
  host = provider;
  Value saved = zx_get(input, "saved"), op = zx_get(input, "op"),
        args = zx_get(input, "args"), result = zxv_undefined();
  if (zx_truth(saved)) {
    lastRefresh = zx_number(zx_get(saved, "lastRefresh"));
    settling = zx_number(zx_get(saved, "settling"));
    cancelled = zx_number(zx_get(saved, "cancelled"));
    lastManagerPoll = zx_number(zx_get(saved, "lastManagerPoll"));
    managerFailed = zx_number(zx_get(saved, "managerFailed"));
    managerActive = zx_number(zx_get(saved, "managerActive"));
    haveSnapshot = zx_number(zx_get(saved, "haveSnapshot"));
    pendingVolumes = zx_get(saved, "pendingVolumes");
    sourceTab = zx_get(saved, "sourceTab");
    sourcePath = zx_get(saved, "sourcePath");
    removedPath = zx_get(saved, "removedPath");
    openAfterMount = zx_get(saved, "openAfterMount");
    connection = zx_get(saved, "connection");
  }
  if (zx_equal(op, "deviceKey"))
    result = deviceKey(zx_get(args, 0));
  if (zx_equal(op, "deviceVisible"))
    result = deviceVisible(zx_get(args, 0));
  if (zx_equal(op, "toggleDevice"))
    toggleDevice(zx_get(args, 0));
  if (zx_equal(op, "savedDeviceKeys"))
    result = savedDeviceKeys(zx_get(args, 0));
  if (zx_equal(op, "deviceChoices"))
    result = deviceChoices();
  if (zx_equal(op, "volumeAt"))
    result = volumeAt(zx_get(args, 0));
  if (zx_equal(op, "freeSpace"))
    result = freeSpace(zx_get(args, 0), zx_get(args, 1));
  if (zx_equal(op, "openDevice"))
    openDevice(zx_get(args, 0), zx_get(args, 1));
  if (zx_equal(op, "ejectLabel"))
    result = ejectLabel(zx_get(args, 0));
  if (zx_equal(op, "deviceAction"))
    deviceAction(zx_get(args, 0), zx_get(args, 1));
  if (zx_equal(op, "cancelDevice"))
    cancelDevice();
  if (zx_equal(op, "connectServer"))
    connectServer();
  if (zx_equal(op, "enterLocation"))
    enterLocation(zx_get(args, 0), zx_get(args, 1), zx_get(args, 2));
  if (zx_equal(op, "toggleAutomount"))
    toggleAutomount();
  if (zx_equal(op, "toggleVolumeManager"))
    toggleVolumeManager();
  if (zx_equal(op, "configureVolumeManager"))
    configureVolumeManager();
  if (zx_equal(op, "setManagerActive"))
    setManagerActive(zx_get(args, 0));
  if (zx_equal(op, "tickDevices"))
    result = tickDevices(zx_number(zx_get(args, 0)));
  saved = zx_object();
  zx_set(saved, "lastRefresh", lastRefresh);
  zx_set(saved, "settling", settling);
  zx_set(saved, "cancelled", cancelled);
  zx_set(saved, "lastManagerPoll", lastManagerPoll);
  zx_set(saved, "managerFailed", managerFailed);
  zx_set(saved, "managerActive", managerActive);
  zx_set(saved, "haveSnapshot", haveSnapshot);
  zx_set(saved, "pendingVolumes", pendingVolumes);
  zx_set(saved, "sourceTab", sourceTab);
  zx_set(saved, "sourcePath", sourcePath);
  zx_set(saved, "removedPath", removedPath);
  zx_set(saved, "openAfterMount", openAfterMount);
  zx_set(saved, "connection", connection);
  return zx_props("result", result, "saved", saved);
}
