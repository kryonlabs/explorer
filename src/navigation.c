#include "state-access.h"
#include <zx.h>
#ifndef get
#define get(module, name) zx_import(module, name)
#endif
#define store(name) get("./store-core.c", name)
#define nav(name) navField(name)
#define network(name) get("./network-core.c", name)
#define read(s) zx_get(s, "value")
#define put(s, v) zx_set(s, "value", v)
#define state(name) read(storeField(name))
#define has(o, k) zx_truth(zx_get(o, k))
#define num(o, k) zx_number(zx_get(o, k))
#define current() zx_call(store("currentTab"))
#define split() zx_truth(read(navField("split")))
#define activePane() zx_number(read(navField("activePane")))
#define fail(message) put(storeField("error"), message)
#define push(a, b) zx_method(a, "push", b)
#define cwd(t) zx_get(t, "cwd")

// The active pane lives in the store. Swap the whole snapshot, including
// messages, when focus crosses the divider.
static Value parked;
static Value pane(Value tabs, int active, Value status, Value error) {
  return zx_props("tabs", tabs, "active", active, "status", status, "error",
                  error);
}
static Value emptyPane(void) { return pane(zx_array(), 0, zx(""), zx("")); }
static Value other(void) {
  if (!zx_truth(parked))
    parked = zx_signal(emptyPane());
  return read(parked);
}
static Value snapshot(void) {
  return pane(state("tabs"), zx_number(state("active")), state("status"),
              state("error"));
}
static void loadPane(Value p) {
  put(storeField("tabs"), zx_get(p, "tabs"));
  put(storeField("active"), zx_get(p, "active"));
  put(storeField("status"), zx_get(p, "status"));
  put(storeField("error"), zx_get(p, "error"));
}
Value paneTabs(int index) {
  return index == activePane() ? state("tabs") : zx_get(other(), "tabs");
}
int paneActive(int index) {
  return index == activePane() ? zx_number(state("active"))
                               : num(other(), "active");
}
Value paneTab(int index) { return zx_get(paneTabs(index), paneActive(index)); }
void toggleSidePane(Value tree) {
  put(storeField("sidebarVisible"),
      zx_bool(!zx_truth(state("sidebarVisible")) ||
              !zxv_equal(read(navField("treeVisible")), tree)));
  put(navField("treeVisible"), tree);
}
static Value restoreSide(Value paths, int first, int end, int selected) {
  Value tabs = zx_array();
  int active = 0;
  for (int i = first; i < end; i++) {
    Value path = zx_get(paths, i);
    if (!zxv_is_string(path) || !zx_truth(zx_method(path, "startsWith", "/")))
      continue;
    Value folder = zx_call(store("resolvePath"), "/", path);
    if (zx_truth(zx_call(store("insideTrash"), folder)))
      continue;
    Value tab = zx_call(store("prepareFolderTab"), folder);
    if (!zx_truth(tab))
      continue;
    if (i <= selected)
      active = zx_length(tabs);
    push(tabs, tab);
  }
  return pane(tabs, active,
              zx_length(tabs)
                  ? zx_call(store("listingMessage"), zx_get(tabs, active))
                  : zx(""),
              zx(""));
}
static void dispose(Value tabs) {
  for (int i = 0; i < zx_length(tabs); i++)
    zx_call(store("disposeTab"), zx_get(tabs, i));
}
void restorePanes(Value paths, int selected, int boundary, int alternate,
                  double ratio) {
  int n = zx_length(paths), count = boundary > 0 && boundary < n ? boundary : n,
      rightActive = selected >= count && count < n;
  Value left = restoreSide(paths, 0, count, rightActive ? alternate : selected),
        right =
            restoreSide(paths, count, n, rightActive ? selected : alternate);
  int l = zx_length(zx_get(left, "tabs")), r = zx_length(zx_get(right, "tabs"));
  if (!l && !r)
    return;
  // Acquire all replacement watches before retiring any current ones.
  dispose(state("tabs"));
  dispose(zx_get(other(), "tabs"));
  int useRight = !l || (rightActive && r);
  loadPane(useRight ? right : left);
  put(parked, useRight ? left : right);
  put(navField("split"), zx_bool(l && r));
  put(navField("activePane"), useRight && l ? 1 : 0);
  if (ratio >= 1 && ratio <= 99)
    put(navField("splitRatio"), ratio);
}
void activatePane(int index) {
  if (index == activePane() || !split())
    return;
  Value previous = snapshot();
  loadPane(other());
  put(parked, previous);
  put(navField("activePane"), index);
}
void focusFiles(void) {
  zxv_focus(zx_join("explorer-files-", zx_text(activePane())));
}
void otherPane(void) {
  if (split()) {
    activatePane(1 - activePane());
    focusFiles();
  }
}
static void collapse(void) {
  put(parked, emptyPane());
  put(navField("activePane"), 0);
  put(navField("split"), zx_bool(0));
}
void toggleSplit(void) {
  if (split()) {
    dispose(zx_get(other(), "tabs"));
    collapse();
  } else {
    Value previous = snapshot();
    // A split starts with the same independent history as Ctrl+T.
    zx_call(store("newTab"));
    if (zx_length(state("tabs")) == zx_length(zx_get(previous, "tabs")))
      return;
    other();
    put(parked, pane(zx_list(current()), 0, state("status"), state("error")));
    loadPane(previous);
    put(navField("split"), zx_bool(1));
  }
  focusFiles();
}
void requestSplit(void) {
  Value tabs = zx_get(other(), "tabs");
  int n = zx_length(tabs);
  if (split() && n > 1) {
    Value next = zx_call(store("makeDialog"), "closePane"), names = zx_array();
    zx_set(next, "title", zx_join("Close ", zx_text(n), " tabs?"));
    zx_set(next, "text", "Closing the other pane will close all of its tabs.");
    for (int i = 0; i < n; i++)
      push(names, zx_get(zx_get(tabs, i), "id"));
    zx_set(next, "names", names);
    zx_call(store("openDialog"), next);
    return;
  }
  if (split() && n)
    zx_call(store("rememberClosed"), zx_get(tabs, 0));
  toggleSplit();
}
void confirmClosePane(void) {
  Value request = state("dialog");
  if (!zx_equal(zx_get(request, "kind"), "closePane"))
    return;
  zx_call(store("closeDialog"));
  Value tabs = zx_get(other(), "tabs"), names = zx_get(request, "names");
  int n = zx_length(tabs), active = num(other(), "active");
  if (!split() || n != zx_length(names))
    return;
  for (int i = 0; i < n; i++)
    if (!zxv_equal(zx_get(zx_get(tabs, i), "id"), zx_get(names, i)))
      return;
  for (int i = 0; i < n; i++)
    if (i != active)
      zx_call(store("rememberClosed"), zx_get(tabs, i));
  zx_call(store("rememberClosed"), zx_get(tabs, active));
  toggleSplit();
}
void closePaneTab(void) {
  int last = zx_length(state("tabs")) == 1;
  if (last && !split()) {
    if (zx_truth(state("busy")) || zx_length(state("queued")) ||
        zx_truth(read(deviceField("deviceBusy"))) ||
        zx_length(read(zx_call(network("networkValue"), "serverQueue"))) ||
        zx_truth(read(zx_call(network("networkValue"), "networkAction")))) {
      fail("Finish or cancel the current operation before closing this window");
      return;
    }
    if (zx_truth(zx_call(get("./resident.c", "withdraw"))))
      return;
  }
  if (last && split()) {
    zx_call(store("rememberClosed"), current());
    zx_call(store("disposeTab"), current());
    loadPane(other());
    collapse();
  } else
    zx_call(store("closeTab"));
  focusFiles();
}
void closeTabAt(int p, int index) {
  if (!has(paneTabs(p), index))
    return;
  int previous = activePane();
  activatePane(p);
  if (zx_length(state("tabs")) == 1) {
    closePaneTab();
    return;
  }
  zx_call(store("closeTab"), index);
  activatePane(previous);
  focusFiles();
}
void moveTabToOtherPane(void) {
  if (!split())
    toggleSplit();
  if (!split())
    return;
  Value source = current();
  if (zx_length(state("tabs")) == 1) {
    zx_call(store("newTab"), cwd(source));
    if (zx_length(state("tabs")) == 1)
      return;
  }
  Value next = zx_method(zx_get(other(), "tabs"), "slice", 0);
  push(next, source);
  put(parked, pane(next, zx_length(next) - 1, zx(""), zx("")));
  Value tabs = state("tabs"), kept = zx_array();
  for (int i = 0; i < zx_length(tabs); i++)
    if (!zxv_equal(zx_get(tabs, i), source))
      push(kept, zx_get(tabs, i));
  put(storeField("tabs"), kept);
  if (zx_number(state("active")) >= zx_length(kept))
    put(storeField("active"), zx_length(kept) - 1);
  otherPane();
}
static int selectReturnFolder(void) {
  Value tab = current(), child = zx_get(tab, "returnFolder");
  if (!zx_truth(child) || has(state("dialog"), "kind") ||
      zx_truth(state("editingLocation")))
    return 0;
  int p = activePane();
  if (has(storeField("mountedParents"), cwd(tab))) {
    Value listing = zx_call(network("currentListing"), cwd(tab));
    if (!zx_truth(listing))
      return 0;
    if (!has(listing, "message") && !has(tab, "remote")) {
      Value rows = zx_call(network("networkRows"), p, tab, listing),
            path = zx_truth(zx_method(child, "endsWith", "/"))
                       ? zx_method(child, "slice", 0, -1)
                       : child,
            slash = zx_join(path, "/");
      for (int i = 0; i < zx_length(rows); i++) {
        Value row = zx_get(rows, i), uri = zx_get(row, "uri");
        if (has(row, "browse") &&
            (zxv_equal(uri, path) || zxv_equal(uri, slash))) {
          zx_call(network("markLocations"), rows, "row", i, zx_bool(0), zx_bool(0));
          zxv_focus(zx_join("network-item-", zx_text(p), "-", zx_text(i)));
          return 1;
        }
      }
    }
  } else {
    Value dir = zx_get(tab, "directory"), entries = zx_get(tab, "entries");
    if (zx_truth(dir) && has(dir, "loading"))
      return 0;
    if ((!zx_truth(dir) || !has(dir, "error")) && num(tab, "anchor") < 0) {
      for (int i = 0; i < zx_length(entries); i++) {
        Value entry = zx_get(entries, i);
        if (zx_equal(zx_get(entry, "kind"), "dir") &&
            zxv_equal(zx_call(store("entryPath"), tab, entry), child)) {
          zx_call(store("clickRow"), i, zx_bool(0), zx_bool(0));
          zxv_focus(zx_join("explorer-entry-", zx_text(p), "-", zx_text(i)));
          return 1;
        }
      }
    }
  }
  // Forget a hidden or removed child so a later refresh cannot select it.
  Value tabs = zx_method(state("tabs"), "slice", 0), next = zx_object(),
        keys = zxv_keys(tab);
  for (int i = 0; i < zx_length(keys); i++) {
    Value key = zx_get(keys, i);
    if (!zx_equal(key, "returnFolder"))
      zx_set(next, key, zx_get(tab, key));
  }
  zx_set(tabs, state("active"), next);
  put(storeField("tabs"), tabs);
  return 1;
}
Value tickPanes(double time) {
  int selected = selectReturnFolder();
  if (!split())
    return zx_bool(selected);
  Value old = other(), tabs = zx_get(old, "tabs"), next = zx_array();
  int changed = 0;
  for (int i = 0; i < zx_length(tabs); i++) {
    Value previous = zx_get(tabs, i),
          tab = zx_call(store("tickTab"), previous, time);
    if (!zxv_equal(tab, previous))
      changed = 1;
    push(next, tab);
  }
  if (changed)
    put(parked, pane(next, num(old, "active"), zx_get(old, "status"),
                     zx_get(old, "error")));
  return zx_bool(changed || selected);
}
Value openFolderWindow(Value path) {
  if (!zx_truth(zx_call(store("canOpenWindow"), path))) {
    fail("This location cannot be opened in an independent window");
    return zx_bool(0);
  }
  Value result = zx_call(store("launchFolderWindow"), path);
  if (!has(result, "ok"))
    fail(zx_get(result, "message"));
  return zx_get(result, "ok");
}
void middleOpen(Value path) {
  if (zx_truth(read(navField("middleWindow"))))
    openFolderWindow(path);
  else
    zx_call(store("openFolderTab"), path);
}
void newWindow(Value selection) {
  if (!zx_truth(selection))
    openFolderWindow(cwd(current()));
  else if (!zx_truth(
               zx_call(network("remoteCommand"), activePane(), "openWindow")))
    zx_call(store("openSelectedFolders"), zx_bool(1));
}
Value canDetach(void) {
  return zx_bool(!zx_truth(state("busy")) &&
                 (zx_length(state("tabs")) > 1 || split()) &&
                 !has(current(), "searching") &&
                 zx_truth(zx_call(store("canOpenWindow"), cwd(current()))));
}
void detachTab(void) {
  if (zx_truth(canDetach()) && zx_truth(openFolderWindow(cwd(current()))))
    closePaneTab();
}
void transferToOtherPane(Value move) {
  if (!split())
    return;
  Value destination = cwd(paneTab(1 - activePane()));
  if (zxv_equal(destination, cwd(current())) && !has(current(), "searching")) {
    fail("Choose a different folder in the other pane");
    return;
  }
  if (!zx_truth(
          zx_call(network("transferRemote"), activePane(), destination, move)))
    zx_call(store("transferSelection"), destination, move);
}
