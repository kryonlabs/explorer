#include "desktop-client.h"
#include "state-access.h"
#include <zx.h>
#ifndef binding
#define binding(module, name) zx_import(module, name)
#endif
#define store(k) binding("./store-core.c", k)
#define model(k) binding("./model.c", k)
#define nav(k) binding("./navigation.c", k)
#define device(k) binding("./devices.c", k)
#define host(k) binding("./startup-host.c", k)
#define read(s) zx_get(s, "value")
#define write(s, v) zx_set(s, "value", v)
#define active(s) zx_truth(read(s))
#define state(k) read(storeField(k))
#define has(o, k) zx_truth(zx_get(o, k))
#define eq(a, b) zxv_equal(a, zx(b))
#define push(a, v) zxv_append(a, v)
#define problem(v) write(storeField("error"), v)
#define current() zx_call(store("currentTab"))
#define statPath(p)                                                            \
  zx_call(binding("ziran/namespace/filesystem.c", "filesystem_request"),       \
          zx_props("action", "stat", "path", p))
#define home() storeField("homeDirectory")
#define focusFiles() zx_call(nav("focusFiles"))
#define printLine(s) zx_call(host("output"), s)
#define starts(s, p) zx_truth(zx_method(s, "startsWith", p))
#define indexOf(s, p) ((int)zx_number(zx_method(s, "indexOf", p)))
static Value pending, servers, opening;
static int initialized, restored, forwarded, listening = -1, receiveTabs;
static double lastRequest = -100;
static void initialize(void) {
  if (initialized)
    return;
  initialized = 1;
  pending = zx_array();
  servers = zx_array();
  opening = zxv_undefined();
}
static Value copyTab(Value tab) {
  Value result = zx_object(), keys = zxv_keys(tab);
  for (int i = 0; i < zx_length(keys); i++) {
    Value key = zx_get(keys, i);
    zx_set(result, key, zx_get(tab, key));
  }
  return result;
}
static Value folderFor(Value path) {
  return zx_props("path", path, "wanted", zx_object(), "hidden", zx_bool(0),
                  "tab", "");
}
static int hidden(Value name, int file, Value names) {
  return zx_truth(zx_call(model("isHidden"), name, zx_bool(file), names));
}
static void openArguments(Value args, Value method);
#include "startup-server.h"

// Do not select the first page of a listing while later pages are outstanding.
static int selectPending(Value folder, Value list, Value waiting) {
  for (int i = 0; i < zx_length(list); i++) {
    Value tab = zx_get(list, i);
    if (!zxv_equal(zx_get(tab, "id"), zx_get(folder, "tab")) ||
        !zxv_equal(zx_get(tab, "cwd"), zx_get(folder, "path")) ||
        has(tab, "searching"))
      continue;
    Value directory = zx_get(tab, "directory");
    if (zx_truth(directory) && has(directory, "loading")) {
      push(waiting, folder);
      return 0;
    }
    Value selected = zx_array(), entries = zx_get(tab, "entries"),
          wanted = zx_get(folder, "wanted");
    int focus = -1;
    for (int k = 0; k < zx_length(entries); k++) {
      Value path = zx_call(store("entryPath"), tab, zx_get(entries, k));
      int mark = zxv_equal(zx_get(wanted, path), zx_bool(1));
      push(selected, zx_bool(mark));
      if (mark && focus < 0)
        focus = k;
    }
    if (focus < 0)
      return 0;
    Value next = copyTab(tab);
    zx_set(next, "selected", selected);
    zx_set(next, "focus", focus);
    zx_set(next, "anchor", focus);
    zx_set(list, i, next);
    return 1;
  }
  return 0;
}
Value tickStartup(void) {
  initialize();
  if (!active(deviceField("deviceBusy")) && !has(state("dialog"), "kind")) {
    if (zx_truth(opening))
      return zx_bool(finishServer(opening));
    if (zx_length(servers)) {
      zx_call(store("newTab"), home());
      if (!active(storeField("error")))
        openServer();
      else
        zx_method(servers, "shift");
      return zx_bool(1);
    }
  }
  if (!zx_length(pending))
    return zx_bool(0);
  Value waiting = zx_array(), list = zx_method(state("tabs"), "slice", 0);
  int changed = 0;
  for (int i = 0; i < zx_length(pending); i++)
    changed |= selectPending(zx_get(pending, i), list, waiting);
  pending = waiting;
  if (changed) {
    write(storeField("tabs"), list);
    zx_call(store("selectTab"), state("active"));
  }
  return zx_bool(changed);
}
void openItemLocation(Value path) {
  initialize();
  Value dir = zx_call(model("parentPath"), path);
  zx_call(store("navigateTracked"), dir);
  if (active(storeField("error")) || !zxv_equal(zx_get(current(), "cwd"), dir))
    return;
  Value info = statPath(path), entry = zx_get(info, "entry");
  int file =
      has(info, "ok") && zx_truth(entry) && eq(zx_get(entry, "kind"), "file");
  int show = hidden(zx_call(model("baseName"), path), file,
                    zx_call(model("hiddenNames"), dir));
  if (show && !has(current(), "showHidden"))
    zx_call(store("toggleHidden"));
  Value folder = folderFor(dir);
  zx_set(zx_get(folder, "wanted"), path, zx_bool(1));
  zx_set(folder, "tab", zx_get(current(), "id"));
  push(pending, folder);
  tickStartup();
  focusFiles();
}
#include "startup-arguments.h"
Value startExplorer(void) {
  initialize();
  if (zx_truth(zx_call(binding("./windows.c", "startLocalTabs"))))
    return zx_bool(1);
  Value args = zx_call(binding("ziran/process/command.c", "zx_command_argv"));
  if (zx_length(args) == 2 && eq(zx_get(args, 1), "--daemon")) {
    if (zx_truth(zx_call(binding("./resident.c", "beginResident"))))
      return zx_bool(1);
    printLine(
        "File Manager --daemon requires desktop window control and a session bus");
    zx_call(store("quitWindow"));
    return zx_bool(0);
  }
  openArguments(args, zx(""));
  if (forwarded) {
    zx_call(store("quitWindow"));
    return zx_bool(0);
  }
  if (active(zx_call(binding("./preferences-state.c", "preferenceValue"),
                     "startSplit")) &&
      !restored)
    zx_call(nav("toggleSplit"));
  return zx_bool(1);
}
static int blocked(void) {
  return zx_length(pending) || zx_truth(opening) || zx_length(servers) ||
         active(deviceField("deviceBusy")) || active(storeField("busy")) ||
         has(state("dialog"), "kind") ||
         active(storeField("editingLocation")) ||
         active(storeField("context")) || active(storeField("menuIndex")) ||
         active(zx_call(binding("./preferences-state.c", "preferenceValue"),
                        "preferencesOpen")) ||
         active(zx_call(binding("./bulk.c", "bulkSignal"))) ||
         active(zx_call(binding("./marks-controller.c", "markValue"),
                        "marksOpen")) ||
         active(
             zx_call(binding("./artwork.c", "artworkValue"), "imagePreview"));
}
Value tickManager(double time) {
  if (time - lastRequest < 100)
    return zx_bool(0);
  lastRequest = time;
  initialize();
  if (listening < 0) {
    Value caps = zx_call(desktopCapabilitiesFn());
    listening = has(caps, "fileManager");
    receiveTabs = has(caps, "windowGroup");
  }
  if (blocked())
    return zx_bool(0);
  Value paths = state("revealPaths");
  if (zx_length(paths)) {
    write(storeField("revealPaths"), zx_array());
    Value failure = state("error");
    openArguments(paths, zx("ShowItems"));
    if (zx_truth(failure))
      problem(failure);
    focusFiles();
    return zx_bool(1);
  }
  if (receiveTabs) {
    Value event = zx_call(desktopOperation("pollFileManager"),
                          zx_props("op", "pollTabs"));
    if (!has(event, "ok"))
      receiveTabs = 0;
    else if (has(event, "method")) {
      openArguments(zx_get(event, "paths"), zx_get(event, "method"));
      focusFiles();
      return zx_bool(1);
    }
  }
  if (!listening)
    return zx_bool(0);
  Value request = zx_call(desktopOperation("pollFileManager"),
                          zx_props("op", "pollFileManager"));
  zx_call(device("setManagerActive"),
          zx_bool(has(request, "ok") && has(request, "active")));
  if (!has(request, "ok") || !has(request, "method"))
    return zx_bool(0);
  openArguments(zx_get(request, "paths"), zx_get(request, "method"));
  if (!has(state("dialog"), "kind"))
    focusFiles();
  return zx_bool(1);
}
