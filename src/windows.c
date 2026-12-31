#include "desktop-client.h"
#include "state-access.h"
#include <zx.h>
#ifndef binding
#define binding(module, name) zx_import(module, name)
#endif
#define store(name) binding("./store-core.c", name)
#define nav(name) binding("./navigation.c", name)
#define read(s) zx_get(s, "value")
#define flag(s) zx_truth(read(s))
#define pref(name)                                                             \
  flag(zx_call(binding("./preferences-state.c", "preferenceValue"), name))
#define split() flag(navField("split"))
#define sleeping() zx_truth(zx_call(binding("./resident.c", "sleeping")))
#define withdraw() zx_truth(zx_call(binding("./resident.c", "withdraw")))
#ifndef windowLabel
#define windowLabel(key)                                                       \
  zx_call(binding("./sidebar-labels.c", "sidebarLabel"), key)
#endif
#define trackSize binding("./geometry.c", "trackSize")

static Value currentPath(void) {
  return zx_get(zx_call(store("currentTab")), "cwd");
}
Value explorerTitle(void) {
  Value path = currentPath(), folder;
  if (zx_truth(zx_call(store("isTrash"))))
    folder = windowLabel("Trash");
  else {
    folder = zx_call(store("virtualName"), path);
    if (zx_equal(path, "computer:///") || zx_equal(path, "recent:///") ||
        zx_equal(path, "network:///"))
      folder = windowLabel(folder);
    else if (!zx_truth(folder))
      folder = pref("fullTitle") ? path
               : zx_equal(path, "/")
                   ? windowLabel("File System")
                   : zx_call(binding("./model.c", "baseName"), path);
  }
  return pref("titleSuffix") ? zx_join(folder, " — File Manager") : folder;
}
static int working(void) {
  return flag(storeField("busy")) || zx_length(read(storeField("queued"))) ||
         flag(deviceField("deviceBusy")) ||
         zx_length(read(zx_call(binding("./network-core.c", "networkValue"),
                                "serverQueue"))) ||
         flag(zx_call(binding("./network-core.c", "networkValue"),
                      "networkAction"));
}
static int editing(void) {
  return zx_truth(zx_get(read(storeField("dialog")), "kind")) ||
         pref("preferencesOpen") ||
         flag(zx_call(binding("./bulk.c", "bulkSignal"))) ||
         flag(zx_call(binding("./marks-controller.c", "markValue"),
                      "marksOpen")) ||
         flag(
             zx_call(binding("./artwork.c", "artworkValue"), "imagePreview")) ||
         flag(storeField("editingLocation"));
}
static int tabCount(void) {
  return zx_length(zx_call(nav("paneTabs"), 0)) +
         (split() ? zx_length(zx_call(nav("paneTabs"), 1)) : 0);
}
static int requestClose(int all, int confirmed, int exiting) {
  if (working()) {
    zx_set(storeField("error"), "value",
           "Finish or cancel the current operation before closing this window");
    return 0;
  }
  if (editing())
    return 0;
  int count = tabCount();
  if (pref("confirmClose") && !confirmed && count > 1) {
    Value request = zx_call(store("makeDialog"), "closeWindow");
    zx_set(request, "title", all ? "Close all windows?" : "Close this window?");
    zx_set(request, "text",
           zx_join("This window has ", zx_text(count), " open tabs."));
    zx_set(request, "index", count);
    zx_set(request, "value", all ? "all" : exiting ? "exit" : "");
    zx_call(store("openDialog"), request);
    return 0;
  }
  zx_call(trackSize, 0, zx_bool(1));
  return 1;
}
Value mayCloseWindow(void) {
  return zx_bool(requestClose(0, 0, 0) && !withdraw());
}
void closeWindows(Value all, Value confirmed) {
  if (!requestClose(zx_truth(all), zx_truth(confirmed), 0))
    return;
  if (!zx_truth(all) && withdraw())
    return;
  if (zx_truth(all)) {
    Value result = zx_call(desktopOperation("desktopRequest"),
                           zx_props("op", "closeWindows"));
    if (!zx_truth(zx_get(result, "ok"))) {
      zx_set(storeField("error"), "value", zx_get(result, "message"));
      return;
    }
  }
  zx_call(store("quitWindow"));
}
void confirmWindowClose(void) {
  Value request = read(storeField("dialog"));
  if (!zx_equal(zx_get(request, "kind"), "closeWindow"))
    return;
  zx_call(store("closeDialog"));
  Value mode = zx_get(request, "value");
  int confirmed = zx_equal(zx_get(request, "index"), tabCount());
  if (zx_equal(mode, "exit")) {
    if (requestClose(0, confirmed, 1))
      zx_call(store("quitWindow"));
  } else
    closeWindows(zx_bool(zx_equal(mode, "all")), zx_bool(confirmed));
}

static Value directoryListener, lastDirectory, tabsListener, lastLayout,
    initialLayout;
static int started;
void onDirectoryChanged(Value listener) {
  directoryListener = listener;
  lastDirectory = zxv_undefined();
}
void onLocalTabsChanged(Value listener) {
  tabsListener = listener;
  lastLayout = zxv_undefined();
}
static Value layout(Value folders, double active, double boundary, double other,
                    double ratio) {
  return zx_props("folders", folders, "active", active, "boundary", boundary,
                  "other", other, "ratio", ratio);
}
void restoreLocalTabs(Value folders, double active, double boundary,
                      double other, double ratio) {
  if (!started) {
    initialLayout =
        layout(zx_method(folders, "slice"), active, boundary, other, ratio);
    return;
  }
  zx_call(nav("restorePanes"), folders, active, boundary, other, ratio);
  zx_call(nav("focusFiles"));
}
Value startLocalTabs(void) {
  started = 1;
  Value saved = initialLayout;
  initialLayout = zxv_undefined();
  if (!zx_truth(saved) || !zx_length(zx_get(saved, "folders")))
    return zx_bool(0);
  zx_call(nav("restorePanes"), zx_get(saved, "folders"),
          zx_get(saved, "active"), zx_get(saved, "boundary"),
          zx_get(saved, "other"), zx_get(saved, "ratio"));
  return zx_bool(1);
}
static int localFolder(Value path) {
  return zx_truth(zx_method(path, "startsWith", "/")) &&
         !zx_truth(zx_call(store("insideTrash"), path));
}
static int sameLayout(Value folders, int active, int boundary, int other,
                      double ratio) {
  if (!zx_truth(lastLayout) ||
      !zx_equal(zx_get(lastLayout, "active"), active) ||
      !zx_equal(zx_get(lastLayout, "boundary"), boundary) ||
      !zx_equal(zx_get(lastLayout, "other"), other) ||
      !zx_equal(zx_get(lastLayout, "ratio"), ratio))
    return 0;
  Value prior = zx_get(lastLayout, "folders");
  if (zx_length(prior) != zx_length(folders))
    return 0;
  for (int i = 0; i < zx_length(folders); i++)
    if (!zxv_equal(zx_get(prior, i), zx_get(folders, i)))
      return 0;
  return 1;
}
static int reportLocalTabs(void) {
  Value folders = zx_array();
  int left = 0, right = 0, boundary = 0;
  for (int pane = 0; pane < (split() ? 2 : 1); pane++) {
    Value tabs = zx_call(nav("paneTabs"), pane);
    int selected = zx_number(zx_call(nav("paneActive"), pane)),
        current = zx_length(folders);
    for (int i = 0; i < zx_length(tabs); i++) {
      Value path = zx_get(zx_get(tabs, i), "cwd");
      if (!localFolder(path))
        continue;
      if (i <= selected)
        current = zx_length(folders);
      zx_method(folders, "push", path);
    }
    if (!pane) {
      left = current;
      boundary = zx_length(folders);
    } else
      right = current;
  }
  // Collapse panes containing only virtual tabs in the saved layout.
  if (!boundary)
    left = right;
  if (boundary == zx_length(folders))
    boundary = 0;
  int onRight = boundary && zx_number(read(navField("activePane"))) == 1;
  int active = onRight ? right : left, other = !boundary ? 0
                                               : onRight ? left
                                                         : right;
  double ratio = zx_number(read(navField("splitRatio")));
  if (sameLayout(folders, active, boundary, other, ratio))
    return 0;
  lastLayout = layout(folders, active, boundary, other, ratio);
  zx_call(tabsListener, zx_method(folders, "slice"), active, boundary, other,
          ratio);
  return 1;
}
static int enabled = -1;
static double last = -100;
static int pollWindowGroup(double time) {
  if (time - last < 100)
    return 0;
  last = time;
  if (!sleeping())
    zx_call(trackSize, time, zx_bool(0));
  if (enabled < 0)
    enabled = zx_truth(zx_get(zx_call(desktopCapabilitiesFn()), "windowGroup"));
  if (!enabled)
    return 0;
  Value event =
      zx_call(desktopOperation("pollWindows"), zx_props("op", "pollWindows"));
  if (!zx_truth(zx_get(event, "ok"))) {
    if (sleeping())
      zx_call(store("quitWindow"));
    enabled = 0;
    return 0;
  }
  if (!zx_truth(zx_get(event, "closeRequested")))
    return 0;
  if (sleeping()) {
    zx_call(store("quitWindow"));
    return 1;
  }
  // Consume blocked requests now so an edit finishing cannot close the window.
  if (working() || editing() || flag(storeField("context")) ||
      flag(storeField("menuIndex")))
    return 0;
  if (requestClose(0, 0, 1))
    zx_call(store("quitWindow"));
  return 1;
}
Value tickWindows(double time) {
  int changed = 0;
  if (zx_truth(directoryListener)) {
    Value path = currentPath();
    if (!zxv_equal(path, lastDirectory)) {
      lastDirectory = path;
      zx_call(directoryListener, localFolder(path) ? path : zx(""));
      changed = 1;
    }
  }
  if (zx_truth(tabsListener) && reportLocalTabs())
    changed = 1;
  return zx_bool(pollWindowGroup(time) || changed);
}
