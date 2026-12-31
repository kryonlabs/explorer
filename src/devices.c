#include "desktop-client.h"
#include "state-access.h"
#include <zx.h>

#ifndef deviceLabel
#define deviceLabel(key)                                                       \
  zx_call(zx_import("./sidebar-labels.c", "sidebarLabel"), key)
#endif
#ifndef binding
#define binding(module, name) zx_import(module, name)
#endif
#define store(name) binding("./store-core.c", name)
#define devices(name) deviceField(name)
#define read(name) zx_get(devices(name), "value")
#define write(name, value) zx_set(devices(name), "value", value)
#define update(name, value) zx_set(storeField(name), "value", value)
#define fail(message) update("error", message)
#define has(o, k) zx_truth(zx_get(o, k))
#define enabled(name) has(devices(name), "value")
#define server(uri)                                                            \
  zx_truth(zx_call(binding("./locations.c", "serverAddress"), uri))
#define current() zx_call(store("currentTab"))

Value deviceKey(Value item) {
  if (has(item, "uuid"))
    return zx_join("uuid:", zx_get(item, "uuid"));
  if (has(item, "path"))
    return zx_get(item, "path");
  Value uri = zx_get(item, "uri");
  if (zx_truth(uri) && server(uri))
    return uri;
  return zx_join("session:", zx_text(zx_get(item, "id")));
}
Value deviceVisible(Value key) {
  return zx_bool(zx_number(zx_method(read("hiddenDevices"), "indexOf", key)) <
                 0);
}
void toggleDevice(Value key) {
  write("deviceMenu", 0);
  Value keys = read("hiddenDevices"), next = zx_array();
  for (int i = 0; i < zx_length(keys); i++) {
    Value item = zx_get(keys, i);
    if (!zx_equal(item, key))
      zx_method(next, "push", item);
  }
  if (zx_truth(deviceVisible(key)))
    zx_method(next, "push", key);
  write("hiddenDevices", next);
}
Value savedDeviceKeys(Value keys) {
  Value saved = zx_array();
  for (int i = 0; i < zx_length(keys); i++) {
    Value key = zx_get(keys, i);
    if (zxv_is_string(key) &&
        (zx_truth(zx_method(key, "startsWith", "/")) ||
         zx_truth(zx_method(key, "startsWith", "uuid:")) ||
         zx_equal(key, storeField("COMPUTER")) ||
         zx_equal(key, storeField("NETWORK")) || server(key)))
      zx_method(saved, "push", key);
  }
  return saved;
}
static int listed(Value items, Value field, Value key) {
  for (int i = 0; i < zx_length(items); i++)
    if (zx_equal(zx_get(zx_get(items, i), field), key))
      return 1;
  return 0;
}
static void choice(Value list, Value id, Value label) {
  if (zx_truth(deviceVisible(id)))
    label = zx_join("✓ ", label);
  zx_method(list, "push", zx_props("id", id, "label", label));
}
Value deviceChoices(void) {
  Value list = zx_array(), items = read("devices"), volumes = read("volumes");
  choice(list, zx("/"), deviceLabel("File System"));
  choice(list, storeField("COMPUTER"), deviceLabel("Computer"));
  if (has(zx_call(desktopCapabilitiesFn()), "network"))
    choice(list, storeField("NETWORK"), deviceLabel("Browse Network"));
  for (int i = 0; i < zx_length(items); i++) {
    Value item = zx_get(items, i);
    choice(list, deviceKey(item), zx_get(item, "name"));
  }
  for (int i = 0; i < zx_length(volumes); i++) {
    Value volume = zx_get(volumes, i), path = zx_get(volume, "path");
    if (!zx_equal(path, "/") && !listed(items, zx("path"), path))
      choice(list, path, zx_get(volume, "name"));
  }
  return list;
}
static int within(Value path, Value root) {
  if (!zx_truth(root))
    return 0;
  if (zx_equal(path, root) || zx_equal(root, "/"))
    return 1;
  if (!zx_truth(zx_method(root, "endsWith", "/")))
    root = zx_join(root, "/");
  return zx_truth(zx_method(path, "startsWith", root));
}
Value volumeAt(Value path) {
  Value best = zxv_undefined(), volumes = read("volumes"),
        items = read("devices");
  if (!zx_truth(zx_method(path, "startsWith", "/")))
    return best;
  int length = 0;
  for (int i = 0; i < zx_length(volumes); i++) {
    Value volume = zx_get(volumes, i), root = zx_get(volume, "path");
    if (zx_length(root) > length && within(path, root)) {
      best = volume;
      length = zx_length(root);
    }
  }
  // A deeper mount with unknown capacity masks its containing volume.
  for (int i = 0; i < zx_length(items); i++) {
    Value root = zx_get(zx_get(items, i), "path");
    if (zx_truth(root) && zx_length(root) > length && within(path, root))
      return zxv_undefined();
  }
  return best;
}
Value freeSpace(Value path, Value remote) {
  Value volume = zx_truth(remote) ? remote : volumeAt(path);
  if (!zx_truth(volume))
    return zx("");
  Value size =
      zx_call(binding("./model.c", "formatSize"), zx_get(volume, "free"));
  return zx_method(deviceLabel("%s free"), "replace", "%s",
                   zx_method(size, "replace", ".", deviceLabel(".")));
}
static void visit(Value path, Value destination) {
  if (zx_equal(destination, "current"))
    zx_call(store("navigateTracked"), path);
  else if (zx_equal(destination, "tab"))
    zx_call(store("openFolderTab"), path);
  else {
    Value result = zx_call(store("launchFolderWindow"), path);
    if (!has(result, "ok"))
      fail(zx_get(result, "message"));
  }
}
static void mounted(Value uri, Value name, Value destination) {
  zx_set(storeField("networkNames"), uri, name);
  zx_set(storeField("mountedParents"), uri, storeField("NETWORK"));
  visit(uri, destination);
}
static double lastRefresh = -10000;
static int settling, cancelled;
static Value sourceTab, sourcePath, removedPath, openAfterMount, connection;
static void receive(Value result) {
  int pending = has(result, "ok") && has(result, "pending");
  write("deviceBusy", zx_bool(pending));
  if (pending)
    return;
  Value target = connection;
  connection = zxv_undefined();
  // Drives can disappear shortly after the provider reports success.
  lastRefresh = -10000;
  settling = 4;
  if (!has(result, "ok")) {
    if (!zx_equal(zx_get(result, "error"), "cancelled"))
      fail(zx_get(result, "message"));
    return;
  }
  Value tab = current();
  if (within(zx_get(tab, "cwd"), removedPath))
    zx_call(store("goHome"));
  if (cancelled || zx_equal(openAfterMount, "none"))
    return;
  Value uri = zx_get(result, "uri"),
        path = zx_truth(uri) ? uri : zx_get(result, "path");
  if (!zx_equal(zx_get(tab, "id"), sourceTab) ||
      !zx_equal(zx_get(tab, "cwd"), sourcePath)) {
    update("status", zx_join("Mounted ", path));
    return;
  }
  if (zx_truth(target))
    zx_set(target, "opened", path);
  if (zx_truth(uri))
    mounted(uri, uri, openAfterMount);
  else if (zx_truth(path))
    visit(path, openAfterMount);
}
static void begin(Value request, Value destination, Value removed,
                  Value target) {
  write("deviceMenu", 0);
  if (enabled("deviceBusy")) {
    fail("Finish or cancel the current device operation first");
    return;
  }
  Value op = zx_get(request, "op");
  if (has(storeField("busy"), "value") &&
      (zx_equal(op, "eject") || zx_equal(op, "unmount"))) {
    fail("Wait for file transfers to finish before removing a device");
    return;
  }
  fail("");
  Value tab = current();
  sourceTab = zx_get(tab, "id");
  sourcePath = zx_get(tab, "cwd");
  removedPath = removed;
  openAfterMount = destination;
  connection = target;
  cancelled = 0;
  receive(zx_call(desktopOperation("desktopDevice"), request));
}
void openDevice(Value item, Value destination) {
  write("deviceMenu", 0);
  if (has(item, "path"))
    visit(zx_get(item, "path"), destination);
  else if (has(item, "uri"))
    mounted(zx_get(item, "uri"), zx_get(item, "name"), destination);
  else
    begin(zx_props("op", "mount", "device", zx_get(item, "id")), destination,
          zx(""), zxv_undefined());
}
Value ejectLabel(Value item) {
  Value stop = zx_get(item, "stop");
  if (zx_equal(stop, "remove"))
    return zx("Safely Remove");
  if (zx_equal(stop, "disconnect"))
    return zx("Disconnect");
  if (zx_equal(stop, "stop"))
    return zx("Stop");
  if (zx_equal(stop, "lock"))
    return zx("Lock");
  return zx("Eject");
}
void deviceAction(Value item, Value action) {
  Value removed = zx("");
  if (!zx_equal(action, "mount"))
    removed = zx_get(item, has(item, "path") ? "path" : "uri");
  begin(zx_props("op", action, "device", zx_get(item, "id")), zx("none"),
        removed, zxv_undefined());
}
void cancelDevice(void) {
  if (!enabled("deviceBusy"))
    return;
  cancelled = 1;
  receive(zx_call(desktopOperation("desktopDevice"),
                  zx_props("op", "cancelDevice")));
}
void connectServer(void) {
  zx_call(store("editLocation"));
  update("locationText", "sftp://");
}
void enterLocation(Value path, Value destination, Value target) {
  if (zxv_equal(destination, zxv_undefined()))
    destination = zx("current");
  int here = zx_equal(destination, "current");
  if (zx_equal(zx_call(binding("./model.c", "toLower"),
                       zx_method(path, "slice", 0, 5)),
               "file:")) {
    Value local = zx_call(binding("./locations.c", "localFilePath"), path);
    if (!zx_truth(local))
      fail("Invalid local file address");
    else if (here)
      zx_call(store("openPath"), local);
    else
      visit(local, destination);
    return;
  }
  if (zx_equal(path, "trash:///")) {
    if (here)
      zx_call(store("showTrash"));
    else {
      Value trash = zx_call(store("resolveTrash"));
      if (zx_truth(trash))
        visit(trash, destination);
    }
    return;
  }
  int scheme = zx_number(zx_method(path, "indexOf", "://"));
  if (zx_truth(zx_call(store("virtualName"), path)) || scheme <= 0 ||
      zx_number(zx_method(path, "indexOf", "/")) < scheme) {
    if (zx_truth(target))
      zx_set(target, "opened", path);
    visit(path, destination);
  } else if (!has(zx_call(desktopCapabilitiesFn()), "devices"))
    fail("Network connections require desktop filesystem access");
  else if (zx_equal(destination, "window"))
    visit(path, destination);
  else
    begin(zx_props("op", "connect", "uri", path), destination, zx(""), target);
}
// Xfce's volume manager mounts drives itself, so only one manager runs.
static int managerActive, managerFailed, haveSnapshot;
static double lastManagerPoll = -1000;
static Value pendingVolumes;
void toggleAutomount(void) {
  write("automount", zx_bool(!enabled("automount")));
  if (enabled("automount"))
    write("volumeManager", zx_bool(0));
}
void toggleVolumeManager(void) {
  write("volumeManager", zx_bool(!enabled("volumeManager")));
  managerFailed = 0;
  if (enabled("volumeManager"))
    write("automount", zx_bool(0));
}
void configureVolumeManager(void) {
  Value result = zx_call(desktopOperation("desktopRequest"),
                         zx_props("op", "action", "path", "/", "argv",
                                  zx_list("thunar-volman-settings"),
                                  "startupName", "Removable Drives and Media"));
  if (!has(result, "ok"))
    fail(
        zx_join("Cannot open the volume manager: ", zx_get(result, "message")));
}
static int runVolumeManager(double time) {
  if (!enabled("volumeManager") || !managerActive || managerFailed ||
      time - lastManagerPoll < 1000)
    return 0;
  lastManagerPoll = time;
  Value result = zx_call(desktopOperation("desktopRequest"),
                         zx_props("op", "pollVolumeManager"));
  if (has(result, "ok"))
    return 0;
  managerFailed = 1;
  fail(zx_get(result, "message"));
  return 1;
}
void setManagerActive(Value active) {
  managerActive = zx_truth(active);
  if (!managerActive)
    pendingVolumes = zx_array();
}
static void checkNewVolumes(Value items) {
  if (!haveSnapshot || !enabled("automount") || !managerActive)
    pendingVolumes = zx_array();
  else {
    Value old = read("devices");
    for (int i = 0; i < zx_length(items); i++) {
      Value item = zx_get(items, i), id = zx_get(item, "volumeId");
      if (zx_truth(id) && has(item, "shouldAutomount") &&
          !listed(old, zx("volumeId"), id))
        zx_method(pendingVolumes, "push", id);
    }
  }
  haveSnapshot = 1;
  if (enabled("deviceBusy"))
    return;
  // Recheck queued IDs against the latest snapshot before mounting.
  while (zx_length(pendingVolumes)) {
    Value id = zx_method(pendingVolumes, "shift");
    for (int i = 0; i < zx_length(items); i++) {
      Value item = zx_get(items, i);
      if (zx_equal(zx_get(item, "volumeId"), id) &&
          has(item, "shouldAutomount") && has(item, "canMount") &&
          !has(item, "mounted")) {
        deviceAction(item, zx("mount"));
        return;
      }
    }
  }
}
static int different(Value a, Value b) {
  return !zx_equal(zxv_json_stringify(a), zxv_json_stringify(b));
}
Value tickDevices(double time) {
  int changed = 0;
  Value address = zx_get(storeField("linkedAddress"), "value");
  if (zx_truth(address)) {
    update("linkedAddress", "");
    enterLocation(address, zx("current"), zxv_undefined());
    changed = 1;
  }
  if (enabled("deviceBusy")) {
    receive(zx_call(desktopOperation("desktopDevice"),
                    zx_props("op", "pollDevice")));
    changed = !enabled("deviceBusy");
  }
  if (runVolumeManager(time))
    changed = 1;
  if (time - lastRefresh < (settling ? 500 : 5000))
    return zx_bool(changed);
  if (settling)
    settling--;
  lastRefresh = time;
  Value caps = zx_call(desktopCapabilitiesFn()), failure = zx("");
  if (has(caps, "volumes")) {
    Value result =
        zx_call(desktopOperation("desktopVolumes"), zx_props("op", "volumes"));
    if (!has(result, "ok"))
      failure = zx_get(result, "message");
    else if (different(zx_get(result, "volumes"), read("volumes"))) {
      write("volumes", zx_get(result, "volumes"));
      changed = 1;
    }
  }
  if (has(caps, "devices")) {
    Value result =
        zx_call(desktopOperation("desktopDevices"), zx_props("op", "devices"));
    if (!has(result, "ok"))
      failure = zx_get(result, "message");
    else {
      Value items = zx_get(result, "devices");
      checkNewVolumes(items);
      if (different(items, read("devices"))) {
        write("devices", items);
        write("deviceMenu", 0);
        changed = 1;
      }
    }
  }
  Value cwd = zx_get(current(), "cwd"), parents = storeField("mountedParents"),
        names = storeField("networkNames");
  if (has(parents, cwd) && zx_equal(zx_get(names, cwd), cwd)) {
    Value parent = storeField("NETWORK"),
          trail = zx_call(binding("./locations.c", "mountedTrail"), cwd,
                          read("devices"));
    for (int i = 0; i < zx_length(trail); i++) {
      Value step = zx_get(trail, i), uri = zx_get(step, "uri");
      zx_set(parents, uri, parent);
      zx_set(names, uri, zx_get(step, "name"));
      parent = uri;
      changed = 1;
    }
  }
  if (!zx_equal(failure, read("deviceError"))) {
    write("deviceError", failure);
    changed = 1;
  }
  return zx_bool(changed);
}
