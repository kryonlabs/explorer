#include "state-access.h"
static Value withoutSlash(Value uri) {
  return zx_truth(zx_method(uri, "endsWith", "/"))
             ? zx_method(uri, "slice", 0, -1)
             : uri;
}
static Value queueServer(Value uri, int select, int properties, int bulk) {
  Value end = withoutSlash(uri);
  int slash = zx_number(zx_call(model("lastOf"), end, "/"));
  int child = select && slash >= indexOf(end, "://") + 3;
  Value path = child ? zx_method(end, "slice", 0, slash + 1) : uri;
  Value name =
      child ? zx_call(host("decodeName"), zx_method(end, "slice", slash + 1))
            : zx("");
  if (eq(name, ".") || eq(name, "..") || (bulk && !zx_truth(name)))
    return zx("Choose a file or folder inside the server mount");
  Value request = zxv_undefined();
  for (int i = 0; i < zx_length(servers); i++) {
    Value item = zx_get(servers, i);
    if (zxv_equal(zx_get(item, "path"), path) &&
        has(item, "properties") == properties) {
      request = item;
      break;
    }
  }
  if (!zx_truth(request)) {
    request =
        zx_props("path", path, "opened", "", "names", zx_array(), "properties",
                 zx_bool(properties), "bulk", zx_bool(bulk), "tab", "");
    push(servers, request);
  }
  Value names = zx_get(request, "names");
  if (zx_truth(name) && indexOf(names, name) < 0)
    push(names, name);
  return zx("");
}
static void openServer(void) {
  Value request = zx_method(servers, "shift");
  zx_set(request, "tab", zx_get(current(), "id"));
  zx_call(device("enterLocation"), zx_get(request, "path"), "current", request);
  if (zx_length(zx_get(request, "names")) || has(request, "properties")) {
    opening = request;
    write(storeField("networkRevision"),
          zx_number(state("networkRevision")) + 1);
  }
}
// A mount with a namespace path already has a paged directory snapshot. Match
// it once complete, keeping argument order without one remote stat per item.
static void mountedBatch(Value dir, Value cwd, Value paths, Value wanted) {
  if (!zx_truth(dir) || has(dir, "error") ||
      !zxv_equal(zx_get(dir, "path"), cwd)) {
    problem(zx_truth(dir) && has(dir, "error")
                ? zx_get(dir, "error")
                : zx("Cannot read the mounted folder"));
    return;
  }
  Value entries = zx_get(dir, "entries"), found = zx_object(),
        items = zx_array();
  for (int i = 0; i < zx_length(entries); i++) {
    Value entry = zx_get(entries, i),
          path = zx_call(model("joinPath"), cwd, zx_get(entry, "name"));
    if (has(wanted, path)) {
      Value item = zx_call(model("fileEntry"), entry);
      zx_set(item, "path", path);
      zx_set(found, path, item);
    }
  }
  for (int i = 0; i < zx_length(paths); i++) {
    Value path = zx_get(paths, i);
    if (!has(found, path)) {
      problem(zx_join("Item no longer listed: ", path));
      return;
    }
    push(items, zx_get(found, path));
  }
  zx_call(binding("./bulk.c", "openBulkRenamer"), items, zx_bool(0));
}
static int finishMounted(Value request, Value tab, Value names) {
  Value dir = zx_get(tab, "directory"), cwd = zx_get(tab, "cwd");
  if (has(request, "bulk") && zx_truth(dir) && has(dir, "loading"))
    return 0;
  opening = zxv_undefined();
  if (!zx_length(names)) {
    if (has(request, "properties"))
      zx_call(store("showProperties"));
    return 1;
  }
  Value paths = zx_array(), folder = folderFor(cwd),
        wanted = zx_get(folder, "wanted");
  for (int i = 0; i < zx_length(names); i++) {
    Value path = zx_call(model("joinPath"), cwd, zx_get(names, i));
    push(paths, path);
    zx_set(wanted, path, zx_bool(1));
  }
  if (has(request, "properties"))
    openArguments(paths, zx("ShowItemProperties"));
  else if (has(request, "bulk"))
    mountedBatch(dir, cwd, paths, wanted);
  else {
    zx_set(folder, "tab", zx_get(tab, "id"));
    zx_set(folder, "hidden", zx_get(tab, "showHidden"));
    push(pending, folder);
  }
  return 1;
}
static int finishServer(Value request) {
  Value tab = current(), cwd = zx_get(tab, "cwd"),
        names = zx_get(request, "names");
  if (!zxv_equal(zx_get(tab, "id"), zx_get(request, "tab")) ||
      !zxv_equal(cwd, zx_get(request, "opened")) || has(tab, "searching")) {
    opening = zxv_undefined();
    return 0;
  }
  if (!has(tab, "showHidden"))
    for (int i = 0; i < zx_length(names); i++) {
      if (hidden(zx_get(names, i), 1, zxv_undefined())) {
        zx_call(store("toggleHidden"));
        return 1;
      }
    }
  if (!has(storeField("mountedParents"), cwd))
    return finishMounted(request, tab, names);
  Value listing = zx_call(binding("./network-core.c", "networkListing"), cwd);
  if (!zx_truth(listing) ||
      !zxv_equal(zx_get(listing, "revision"), state("networkRevision")))
    return 0;
  opening = zxv_undefined();
  if (has(listing, "message")) {
    problem(zx_get(listing, "message"));
    return 1;
  }
  Value pane = read(navField("activePane")),
        rows = zx_call(binding("./network-core.c", "networkRows"), pane, tab,
                       listing);
  Value selected = zx_object(), batch = zx_array(), positions = zx_object();
  for (int i = 0; i < zx_length(names); i++) {
    zx_set(positions, zx_join("/", zx_get(names, i)), i);
    push(batch, zx_null());
  }
  int first = -1, count = 0, bulk = has(request, "bulk");
  for (int i = 0; i < zx_length(rows); i++) {
    Value item = zx_get(rows, i), uri = zx_get(item, "uri");
    Value name = zx_call(host("decodeName"),
                         zx_call(model("baseName"), withoutSlash(uri)));
    if (!zxv_is_string(name))
      continue;
    Value index = zx_get(positions, zx_join("/", name));
    if (!zxv_is_number(index))
      continue;
    if (bulk) {
      if (has(batch, index)) {
        problem("More than one server item matches a requested name");
        return 1;
      }
      Value entry = zx_call(binding("./network-entry.c", "serverEntry"), item);
      zx_set(entry, "path", uri);
      zx_set(batch, index, entry);
    }
    if (first < 0)
      first = i;
    zx_set(selected, uri, zx_bool(1));
    count++;
  }
  if (bulk && count != zx_length(names)) {
    problem("Bulk rename cancelled. Some requested server items are missing.");
    return 1;
  }
  if (first >= 0) {
    Value uri = zx_get(zx_get(rows, first), "uri");
    zx_call(store("selectRemote"),
            zx_props("selected", selected, "focus", uri, "anchor", uri));
    zxv_focus(zx_join("network-item-", zx_text(pane), "-", zx_text(first)));
  }
  if (count != zx_length(names))
    problem("Some requested items are no longer in this folder");
  else if (has(request, "properties"))
    zx_call(binding("./network-core.c", "remoteCommand"), pane, "properties");
  else if (bulk)
    zx_call(binding("./bulk.c", "openBulkRenamer"), batch, zx_bool(1));
  return 1;
}
