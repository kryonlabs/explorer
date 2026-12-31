#include "state-access.h"
#ifndef provider
#define provider(module, name) zx_import(module, name)
static Value lastRenamer(void) {
  return zxv_read_data(zx("explorer"), zx("last-renamer"), zx("Number"));
}
static void saveRenamer(Value mode) {
  zxv_write_data(zx("explorer"), zx("last-renamer"), mode);
}
#endif
#define store(n) provider("./store-core.c", n)
#define model(n) provider("./model.c", n)
#define network(n) provider("./network-core.c", n)
#define directory(n) provider("ziran/namespace/directory.c", n)
static Value opened, revision, batch, picker, listing, acceptItems;
static int initialized;
Value bulkSignal(void) {
  if (!initialized) {
    opened = zx_signal(zx_bool(0));
    revision = zx_signal(0);
    listing = zxv_undefined();
    initialized = 1;
  }
  return opened;
}
static void refresh(void) {
  S(revision, "value", zx_number(G(revision, "value")) + 1);
}
static Value isOpen(void) { return G(bulkSignal(), "value"); }
Value pickingFiles(void) { return zx_bool(initialized && zx_truth(listing)); }
void closePicker(void) {
  if (zx_truth(pickingFiles()))
    zx_call(directory("directory_close"), listing);
  listing = picker = acceptItems = zxv_undefined();
  refresh();
}
static void updateRows(void) {
  Value rows = zx_call(model("directoryEntries"), listing, zx_bool(0),
                       zxv_undefined(), zx_bool(0), G(picker, "hidden"));
  for (int i = 0; i < zx_length(rows); i++) {
    Value item = G(rows, i);
    S(item, "path",
      zx_call(model("joinPath"), G(listing, "path"), G(item, "name")));
  }
  S(picker, "visible", rows);
}
static void browse(Value path) {
  if (!eq(zx_method(path, "charAt", 0), "/") ||
      zx_truth(zx_call(store("isTrashPath"), path))) {
    S(picker, "problem", "Choose a local folder outside Trash");
    return;
  }
  Value next = zx_call(directory("directory_open"), path,
                       zx_props("hidden", G(picker, "hidden"), "sort", "name",
                                "watch", zx_bool(0)));
  if (yes(next, "error")) {
    S(picker, "problem", G(next, "error"));
    if (zx_truth(listing))
      zx_call(directory("directory_close"), next);
    else
      listing = next;
    return;
  }
  if (zx_truth(listing))
    zx_call(directory("directory_close"), listing);
  listing = next;
  updateRows();
  S(picker, "location", path);
  S(picker, "page", 0);
  S(picker, "problem", "");
}
void chooseFiles(Value paths) {
  bulkSignal();
  Value tab = zx_call(store("currentTab")), cwd = G(tab, "cwd");
  picker = zx_props("picker", zx_bool(1), "existing", paths, "pattern", "*",
                    "chosen", zx_array(), "hidden", G(tab, "showHidden"),
                    "visible", zx_array(), "location", "", "page", 0);
  browse(eq(zx_method(cwd, "charAt", 0), "/") ? cwd
                                              : storeField("homeDirectory"));
  refresh();
}
Value tickPicker(Value time) {
  if (!zx_truth(pickingFiles()) || !yes(listing, "loading"))
    return zx_bool(0);
  Value updated = zx_call(directory("directory_tick"), listing, time);
  if (yes(listing, "error"))
    S(picker, "problem", G(listing, "error"));
  if (zx_truth(updated)) {
    updateRows();
    refresh();
  }
  return updated;
}
static void pickerEffect(Value op, Value arg) {
  if (eq(op, "close") || eq(op, "accept")) {
    Value add = acceptItems;
    closePicker();
    if (eq(op, "accept"))
      zx_call(add, arg);
    return;
  }
  if (eq(op, "go"))
    browse(zx_call(store("resolvePath"), G(listing, "path"),
                   G(picker, "location")));
  else if (eq(op, "browse"))
    browse(arg);
  else if (eq(op, "hidden")) {
    S(picker, "hidden", zx_bool(!yes(picker, "hidden")));
    browse(G(listing, "path"));
  }
  refresh();
}
Value BulkPicker(Value props) {
  if (!zx_truth(pickingFiles()))
    return node("div", zx_object(), zx_array());
  G(revision, "value");
  acceptItems = G(props, "add");
  S(picker, "path", G(listing, "path"));
  S(picker, "loading", zx_bool(yes(listing, "loading")));
  S(picker, "error", G(listing, "error"));
  return pickerView(zx_props("state", picker, "refresh", zx(refresh), "effect",
                             zx(pickerEffect), "open", zx(pickingFiles),
                             "parentPath", model("parentPath"), "isTrashPath",
                             store("isTrashPath"), "matchPattern",
                             model("matchPattern")));
}
static void replaceItems(Value items, int page) {
  Value paths = zx_array(), tab = zx_call(store("currentTab"));
  for (int i = 0; i < zx_length(items); i++)
    push(paths, zx_call(store("entryPath"), tab, G(items, i)));
  S(batch, "items", items);
  S(batch, "paths", paths);
  S(batch, "page", page);
  S(batch, "focus", zx_bool(0));
  S(batch, "problem", "");
  refresh();
}
static void addItems(Value added) {
  Value items = G(batch, "items");
  replaceItems(zx_method(items, "concat", added), zx_length(items) / BATCH);
}
Value bulkKey(Value event) {
  if (!zx_truth(isOpen()) || yes(batch, "server") || zx_truth(pickingFiles()) ||
      yes(event, "altKey") || yes(event, "shiftKey") ||
      !yes(event, "ctrlKey") ||
      !eq(zx_method(G(event, "key"), "toLowerCase"), "o"))
    return zx_bool(0);
  chooseFiles(G(batch, "paths"));
  return zx_bool(1);
}
void openBulkRenamer(Value initial, Value server) {
  if (zx_truth(isOpen()) || zx_truth(zx_call(store("isTrash"))))
    return;
  Value items = eq(initial, zxv_undefined()) ? zx_call(store("targets"))
                                             : zx_method(initial, "slice");
  Value last = lastRenamer();
  int seconds = zxv_now() / 1000;
  batch = zx_props("server", zx_bool(zx_truth(server)), "listingRevision",
                   G(storeField("networkRevision"), "value"), "openedAt",
                   seconds, "marked", zx_array(), "drafts", zx_object(), "rule",
                   zx_call(provider("./rename.c", "renameRule"),
                           has(modes(), last) ? last : zx("Number")));
  replaceItems(items, 0);
  S(batch, "focus", zx_bool(zx_length(items) > 0));
  S(opened, "value", zx_bool(1));
  if (!zx_length(items))
    chooseFiles(G(batch, "paths"));
}
void renameSelected(Value forceBulk) {
  Value tab = zx_call(store("currentTab")), cwd = G(tab, "cwd");
  if (!yes(storeField("mountedParents"), cwd)) {
    if (zx_truth(forceBulk) || zx_length(zx_call(store("targets"))) > 1)
      openBulkRenamer(zxv_undefined(), zx_bool(0));
    else
      zx_call(store("openPrompt"), "rename", "");
    return;
  }
  Value rows =
      zx_call(network("networkRows"), G(navField("activePane"), "value"), tab,
              zx_call(network("networkListing"), cwd));
  Value selection = zx_call(provider("./network-rules.c", "selectedLocations"), tab, rows);
  if (!zx_length(selection))
    S(storeField("error"), "value", "Select server items to rename");
  else if (!zx_truth(forceBulk) && zx_length(selection) == 1)
    zx_call(network("remoteName"), G(selection, 0), zxv_undefined(), zxv_undefined());
  else {
    Value items = zx_array();
    for (int i = 0; i < zx_length(selection); i++) {
      Value source = G(selection, i),
            item = zx_call(provider("./network-entry.c", "serverEntry"), source);
      S(item, "path", G(source, "uri"));
      push(items, item);
    }
    openBulkRenamer(items, zx_bool(1));
  }
}
static void failBatch(Value message) {
  S(batch, "problem", message);
  refresh();
}
void addBatchPaths(Value incoming) {
  if (!zx_truth(isOpen()) || zx_truth(pickingFiles()))
    return;
  if (yes(batch, "server")) {
    failBatch(
        zx("Select items in the mounted folder before starting Bulk Rename"));
    return;
  }
  Value added = zx_array(), seen = zx_object(), paths = G(batch, "paths");
  for (int i = 0; i < zx_length(paths); i++)
    S(seen, G(paths, i), zx_bool(1));
  for (int i = 0; i < zx_length(incoming); i++) {
    Value path = G(incoming, i);
    if (yes(seen, path))
      continue;
    if (eq(path, "/") || !eq(zx_method(path, "charAt", 0), "/")) {
      failBatch(zx("Choose local files or folders"));
      return;
    }
    Value result =
        zx_call(provider("ziran/namespace/filesystem.c", "filesystem_request"),
                zx_props("action", "stat", "path", path));
    if (!yes(result, "ok") || !yes(result, "entry")) {
      failBatch(yes(result, "ok") ? zx("File unavailable")
                                  : G(result, "message"));
      return;
    }
    Value entry = zx_call(model("fileEntry"), G(result, "entry"));
    S(entry, "name", zx_call(model("baseName"), path));
    S(entry, "path", path);
    push(added, entry);
    S(seen, path, zx_bool(1));
  }
  if (!zx_length(added))
    failBatch(zx("These files are already in the batch"));
  else
    addItems(added);
}
static void closeBatch(void) {
  closePicker();
  batch = zxv_undefined();
  S(opened, "value", zx_bool(0));
  zx_call(provider("./navigation.c", "focusFiles"));
}
static void batchEffect(Value op, Value arg) {
  Value items = G(batch, "items"), paths = G(batch, "paths");
  if (eq(op, "close"))
    closeBatch();
  else if (eq(op, "add"))
    chooseFiles(paths);
  else if (eq(op, "paste")) {
    Value data = zx_call(provider("ziran/clipboard/clipboard", "readFiles"));
    if (!yes(data, "ok"))
      failBatch(G(data, "message"));
    else if (eq(G(data, "action"), "cut"))
      failBatch(zx("Copy files before adding them to the batch"));
    else
      addBatchPaths(G(data, "paths"));
  } else if (eq(op, "sort")) {
    Value rows = zx_array();
    for (int i = 0; i < zx_length(items); i++) {
      Value item = copyObject(G(items, i));
      S(item, "path", G(paths, i));
      push(rows, item);
    }
    replaceItems(zx_call(model("sortedEntries"), rows, "name", arg), 0);
  } else if (eq(op, "submit")) {
    Value problem =
        yes(batch, "server")
            ? zx_call(network("submitServerRenames"), items, paths, arg,
                      G(batch, "listingRevision"))
            : zx_call(store("submitRenameNames"), items, paths, arg);
    if (zx_truth(problem))
      failBatch(problem);
    else {
      saveRenamer(G(G(batch, "rule"), "mode"));
      closeBatch();
    }
  }
}
Value BulkRenamer(void) {
  bulkSignal();
  G(revision, "value");
  if (zx_truth(pickingFiles()))
    return BulkPicker(zx_props("add", zx(addItems)));
  if (!zx_truth(isOpen()))
    return node("div", zx_object(), zx_array());
  return batchView(zx_props(
      "state", batch, "refresh", zx(refresh), "effect", zx(batchEffect), "open",
      zx(isOpen), "renameRule", provider("./rename.c", "renameRule"),
      "letterStart", provider("./rename.c", "letterStart"), "bulkName",
      provider("./rename.c", "bulkName"), "ruleProblem",
      provider("./rename.c", "ruleProblem"), "zoneDate",
      provider("ziran/lua/os", "zoneDate"), "serverRenamePath",
      network("serverRenamePath"), "joinPath", model("joinPath"), "parentPath",
      model("parentPath")));
}
