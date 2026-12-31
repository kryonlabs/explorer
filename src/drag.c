#include "state-access.h"
#include <math.h>
#include <zx.h>
#ifndef get
#define get(module, name) zx_import(module, name)
#define bounds(id) zxv_bounds(id)
#endif
#define clip(name) get("ziran/clipboard/clipboard", name)
#define store(name) get("./store-core.c", name)
#define nav(name) get("./navigation.c", name)
#define network(name) get("./network-core.c", name)
#define read(s) zx_get(s, "value")
#define state(name) read(storeField(name))
#define has(o, k) zx_truth(zx_get(o, k))
#define num(o, k) zx_number(zx_get(o, k))
#define fail(message) zx_set(storeField("error"), "value", message)
#define local(path) zx_truth(zx_method(path, "startsWith", "/"))
#define trash(path) zx_truth(zx_call(store("isTrashPath"), path))
#define server(path)                                                           \
  zx_truth(zx_call(get("./locations.c", "serverAddress"), path))
#define mounted(path) has(storeField("mountedParents"), path)
#define current() zx_call(store("currentTab"))
static int initialized, available, pressed, sourcePane, sourceIndex;
static double startX, startY;
void beginDrag(int pane, int index, Value event) {
  if (num(event, "button") != 0)
    return;
  startX = num(event, "clientX");
  startY = num(event, "clientY");
  sourcePane = pane;
  sourceIndex = index;
  pressed = 1;
}
Value endDrag(void) {
  int clicked = pressed;
  pressed = 0;
  return zx_bool(clicked);
}
Value moveDrag(Value event) {
  if (!pressed || !available ||
      fabs(num(event, "clientX") - startX) +
              fabs(num(event, "clientY") - startY) <
          10)
    return zx_bool(0);
  pressed = 0;
  zx_call(nav("activatePane"), sourcePane);
  if (!has(zx_get(current(), "selected"), sourceIndex))
    zx_call(store("clickRow"), sourceIndex, zx_bool(0), zx_bool(0));
  Value tab = current(), entries = zx_get(tab, "entries"), paths = zx_array();
  for (int i = 0; i < zx_length(entries); i++)
    if (has(zx_get(tab, "selected"), i))
      zx_method(paths, "push",
                zx_call(store("entryPath"), tab, zx_get(entries, i)));
  Value result = zx_call(clip("startDrag"), paths);
  if (!has(result, "ok"))
    fail(zx_get(result, "message"));
  return zx_bool(1);
}
static int inside(Value id, double x, double y) {
  Value box = bounds(id);
  return zx_truth(box) && x >= num(box, "x") &&
         x < num(box, "x") + num(box, "width") && y >= num(box, "y") &&
         y < num(box, "y") + num(box, "height");
}
static Value sidebarTarget(double x, double y) {
  Value folder = zx_call(get("./tree.c", "treeTarget"), x, y);
  if (zx_truth(folder))
    return folder;
  if (inside(zx("explorer-trash"), x, y))
    return zx("trash:///");
  if (inside(zx("explorer-root"), x, y))
    return zx("/");
  Value places = placeField("places"), marks = state("bookmarks"),
        devices = read(deviceField("devices")),
        volumes = read(deviceField("volumes"));
  for (int i = 0; i < zx_length(places); i++)
    if (inside(zx_join("explorer-place-", zx_text(i)), x, y))
      return zx_get(zx_get(places, i), "path");
  for (int i = 0; i < zx_length(marks); i++)
    if (inside(zx_join("explorer-bookmark-", zx_text(i)), x, y))
      return zx_get(marks, i);
  for (int i = 0; i < zx_length(devices); i++)
    if (inside(zx_join("explorer-device-", zx_text(i)), x, y)) {
      Value device = zx_get(devices, i);
      return zx_get(device, has(device, "path") ? "path" : "uri");
    }
  for (int i = 0; i < zx_length(volumes); i++)
    if (inside(zx_join("explorer-volume-", zx_text(i)), x, y))
      return zx_get(zx_get(volumes, i), "path");
  return zx("");
}
static Value deliver(Value drop, Value dest, int remote) {
  Value paths = zx_get(drop, "paths"), action = zx_get(drop, "action"),
        save = zx_get(drop, "save"), selection = zx_get(drop, "selection"),
        cut = zx_bool(zx_equal(action, "cut"));
  int link = zx_equal(action, "link");
  if (zx_truth(save)) {
    // The source application writes the file itself and needs a local path.
    int writable = !remote && local(dest) && !trash(dest);
    Value reply =
        zx_call(clip("saveDrop"),
                writable ? zx_call(get("./model.c", "joinPath"), dest, save)
                         : zx_null());
    if (!writable)
      fail("Drop this file onto a local folder");
    else if (!has(reply, "ok"))
      fail(zx_join(save, ": ", zx_get(reply, "message")));
  } else if (zx_length(paths) && !local(zx_get(paths, 0))) {
    if (link && remote && zx_truth(selection))
      zx_call(network("makeServerLinks"), selection, dest);
    else if (link)
      fail("Create links on the same mounted server");
    else
      zx_call(network("pasteLocations"), paths, dest, cut, zx_bool(remote),
              selection);
  } else if (zx_equal(dest, "trash:///") || trash(dest)) {
    if (link)
      fail("Cannot create a link in Trash");
    else
      zx_call(store("confirmTrashDrop"), paths);
  } else if (remote) {
    if (link)
      fail("Cannot create a local link on a server");
    else
      zx_call(network("uploadFiles"), dest, paths, cut);
  } else if (!local(dest))
    fail("Drop files onto a writable folder");
  else if (link)
    zx_call(store("pastePaths"), paths, zx_bool(0), dest, zx_bool(1));
  else if (!zx_truth(
               zx_call(get("./extensions.c", "offerDrop"), paths, dest, cut)))
    zx_call(store("pastePaths"), paths, cut, dest);
  return zx_bool(1);
}
static void bookmarkDrop(Value drop) {
  Value paths = zx_get(drop, "paths");
  for (int i = 0; i < zx_length(paths); i++) {
    Value path = zx_get(paths, i);
    if (has(drop, "serverFolders") && server(path))
      continue;
    if (!local(path) || trash(path)) {
      fail("Drop folders here to add bookmarks");
      return;
    }
    Value info =
        zx_call(get("ziran/namespace/filesystem.c", "filesystem_request"),
                zx_props("action", "stat", "path", path));
    if (!has(info, "ok")) {
      fail(zx_get(info, "message"));
      return;
    }
    if (!has(info, "entry") ||
        !zx_equal(zx_get(zx_get(info, "entry"), "kind"), "directory")) {
      fail("Only folders can be bookmarked");
      return;
    }
  }
  zx_call(store("addFolderBookmarks"), paths);
}
static Value paneDrop(Value drop, int pane, double x, double y) {
  Value tab = zx_call(nav("paneTab"), pane), dest = zx_get(tab, "cwd"),
        rows = zx_get(tab, "entries");
  int remote = mounted(dest);
  if (trash(dest))
    return deliver(drop, dest, remote);
  if (remote) {
    Value search = zx_get(tab, "search");
    Value listing = zx_truth(search) && has(search, "remote")
                        ? zx_get(search, "remote")
                        : zx_call(network("networkListing"), dest);
    rows = zx_call(network("networkRows"), pane, tab, listing);
    zx_call(nav("activatePane"), pane);
  }
  Value prefix =
      zx_join(remote ? "network-row-" : "explorer-entry-", zx_text(pane), "-");
  for (int i = 0; i < zx_length(rows); i++) {
    Value row = zx_get(rows, i);
    int folder = remote ? has(row, "browse") && !has(row, "file")
                        : zx_equal(zx_get(row, "kind"), "dir");
    if (folder && inside(zx_join(prefix, zx_text(i)), x, y) &&
        zx_truth(
            zx_call(get("./file-view.c", "file_hit"), pane, i, x, y, 1, 1))) {
      dest =
          remote ? zx_get(row, "uri") : zx_call(store("entryPath"), tab, row);
      break;
    }
  }
  if (!remote)
    zx_call(nav("activatePane"), pane);
  return deliver(drop, dest, remote || mounted(dest));
}
Value routeDrop(Value drop) {
  double x = num(drop, "x"), y = num(drop, "y");
  if (zx_truth(state("sidebarVisible")) &&
      inside(zx("explorer-sidebar"), x, y)) {
    if (!has(drop, "save") &&
        (inside(zx("explorer-places-heading"), x, y) ||
         inside(zx("explorer-bookmarks-heading"), x, y))) {
      bookmarkDrop(drop);
      return zx_bool(1);
    }
    Value target = sidebarTarget(x, y);
    if (zx_truth(target))
      return deliver(drop, target, server(target));
  }
  if (zx_equal(state("locationBar"), "buttons") &&
      !zx_truth(state("editingLocation")) &&
      inside(zx("explorer-crumbs"), x, y)) {
    Value paths = zx_call(store("breadcrumbPaths"), zx_get(current(), "cwd"));
    for (int i = 0; i < zx_length(paths); i++)
      if (inside(zx_join("explorer-crumb-", zx_text(i)), x, y)) {
        Value path = zx_get(paths, i);
        return deliver(drop, path, mounted(path));
      }
  }
  int count = zx_truth(read(navField("split"))) ? 2 : 1;
  for (int p = 0; p < count; p++) {
    Value tabs = zx_call(nav("paneTabs"), p);
    for (int i = 0; i < zx_length(tabs); i++) {
      Value tab = zx_get(tabs, i);
      if (inside(zx_join("explorer-tab-", zx_get(tab, "id")), x, y)) {
        Value path = zx_get(tab, "cwd");
        return deliver(drop, path, mounted(path));
      }
    }
    if (inside(zx_join("explorer-files-", zx_text(p)), x, y))
      return paneDrop(drop, p, x, y);
  }
  if (has(drop, "save"))
    zx_call(clip("saveDrop"), zx_null());
  fail("Drop files onto a folder or a file pane");
  return zx_bool(1);
}
Value tickDrops(void) {
  if (!initialized) {
    Value caps = zx_call(clip("fileCapabilities"));
    available = has(caps, "drag");
    if (has(caps, "drop"))
      zx_call(clip("acceptSaves"));
    initialized = 1;
  }
  Value drop = zx_call(clip("readDrop"));
  if (!has(drop, "ok")) {
    Value reason = zx_get(drop, "error");
    if (zx_equal(reason, "empty") || zx_equal(reason, "unsupported"))
      return zx_bool(0);
    fail(zx_get(drop, "message"));
    return zx_bool(1);
  }
  // Modal windows shield the underlying pane. Always answer direct saves once.
  int bulk = zx_truth(read(zx_call(get("./bulk.c", "bulkSignal"))));
  if (has(state("dialog"), "kind") ||
      zx_truth(read(zx_call(get("./preferences-state.c", "preferenceValue"),
                            "preferencesOpen"))) ||
      zx_truth(read(
          zx_call(get("./marks-controller.c", "markValue"), "marksOpen"))) ||
      zx_truth(
          read(zx_call(get("./artwork.c", "artworkValue"), "imagePreview"))) ||
      (bulk && has(drop, "save"))) {
    if (has(drop, "save"))
      zx_call(clip("saveDrop"), zx_null());
    return zx_bool(0);
  }
  if (bulk) {
    zx_call(get("./bulk.c", "addBatchPaths"), zx_get(drop, "paths"));
    return zx_bool(1);
  }
  return routeDrop(drop);
}
