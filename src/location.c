#include "state-access.h"
#include <zx.h>
#ifndef provider
#define provider(module, name) zx_import(module, name)
#endif
#define store(name) provider("./store-core.c", name)
#define directory(name) provider("ziran/namespace/directory.c", name)
#define complete(name) provider("./completion.c", name)
#define read(name) zx_get(storeField(name), "value")
#define write(name, value) zx_set(storeField(name), "value", value)
#define field(obj, key) zx_truth(zx_get(obj, key))
#define eq(a, b) zxv_equal(a, zx(b))

// Keep one snapshot while the user edits the final path component.
static Value snapshot, options, selection;
static int ready;
static void initialize(void) {
  if (ready)
    return;
  options = zx_signal(zx_array());
  selection = zx_signal(-1);
  snapshot = zx_object();
  ready = 1;
}
Value suggestions(void) {
  initialize();
  return zx_get(options, "value");
}
Value highlighted(void) {
  initialize();
  return zx_get(selection, "value");
}
static Value tab(void) { return zx_call(store("currentTab")); }
static Value request(Value text) {
  Value current = tab();
  return zx_call(complete("completionRequest"), text, zx_get(current, "cwd"),
                 storeField("mountedParents"), zx_get(current, "showHidden"));
}
static Value resolve(Value text) {
  return zx_call(store("resolvePath"), zx_get(tab(), "cwd"), text);
}
// Typing may read a cached listing, but must never initiate a connection.
static Value cached(Value parent) {
  if (zx_truth(parent)) {
    Value list = zx_call(provider("./network-core.c", "networkListing"), parent);
    if (zx_truth(list) && !field(list, "message"))
      return zx_get(list, "locations");
  }
  return zxv_undefined();
}
static void openServerPath(Value text, Value query) {
  Value uri = zx_get(query, "uri");
  if (!zx_truth(uri)) {
    if (field(query, "relative"))
      write("error", "This path is outside the mounted folder");
    else
      zx_call(provider("./devices.c", "enterLocation"), text);
    return;
  }
  Value parent = zx_get(query, "openParent"), items = cached(parent);
  if (zx_truth(items))
    for (int i = 0; i < zx_length(items); i++) {
      Value item = zx_get(items, i), target = zx_get(item, "uri");
      int folder = field(item, "browse");
      if (!zxv_equal(target, uri) &&
          !(folder && zxv_equal(target, zx_join(uri, "/"))))
        continue;
      if (folder && !field(item, "link") && !field(item, "file"))
        zx_call(store("visitMounted"), target, zx_get(item, "name"), parent);
      else
        zx_call(provider("./network-core.c", "openLocation"), item);
      return;
    }
  if (zx_truth(zx_get(storeField("mountedParents"), uri)))
    zx_call(store("navigateTracked"), uri);
  else
    zx_call(provider("./devices.c", "enterLocation"), uri);
}
void clearLocation(void) {
  initialize();
  if (field(snapshot, "directory"))
    zx_call(directory("directory_close"), zx_get(snapshot, "directory"));
  snapshot = zx_object();
  zx_set(selection, "value", -1);
  zx_set(options, "value", zx_array());
}
static void replaceText(Value text) {
  write("locationText", text);
  zxv_focus_caret(zx("explorer-address"), zx_length(text));
}
static void browse(Value key) {
  Value text = read("locationText");
  Value result = zx_call(complete("browseMatches"), key, suggestions(),
                         highlighted(), text, request(text));
  Value index = zx_get(result, "index"), replacement = zx_get(result, "text");
  if (zxv_is_number(index))
    zx_set(selection, "value", index);
  if (!zxv_equal(replacement, zxv_undefined()))
    replaceText(replacement);
  if (field(result, "clear"))
    clearLocation();
}
static void filterNames(void) {
  Value text = read("locationText");
  zx_set(options, "value",
         zx_call(complete("matchNames"), zx_get(snapshot, "names"),
                 request(text), text));
}
Value tickLocation(Value time) {
  if (!ready || !field(snapshot, "directory"))
    return zx_bool(0);
  if (!zx_truth(read("editingLocation"))) {
    clearLocation();
    return zx_bool(1);
  }
  Value dir = zx_get(snapshot, "directory");
  if (field(dir, "loading"))
    zx_call(directory("directory_tick"), dir, time);
  if (field(dir, "loading"))
    return zx_bool(0);
  Value excluded =
      field(snapshot, "hidden")
          ? zxv_undefined()
          : zx_call(provider("./model.c", "hiddenNames"), zx_get(dir, "path"));
  Value entries = zx_get(dir, "entries"), names = zx_array();
  for (int i = 0; i < zx_length(entries); i++) {
    Value item = zx_get(entries, i), name = zx_get(item, "name"),
          kind = zx_get(item, "kind");
    if (zx_truth(excluded) &&
        zx_truth(zx_call(provider("./model.c", "isHidden"), name,
                         zx_bool(eq(kind, "file")), excluded)))
      continue;
    zx_method(names, "push", eq(kind, "directory") ? zx_join(name, "/") : name);
  }
  zx_call(directory("directory_close"), dir);
  zx_set(snapshot, "directory", zxv_undefined());
  zx_set(snapshot, "names", names);
  filterNames();
  Value pending = zx_get(snapshot, "pending");
  zx_set(snapshot, "pending", "");
  if (zx_truth(pending))
    browse(pending);
  return zx_bool(1);
}
void updateLocation(Value text) {
  initialize();
  write("locationText", text);
  Value query = request(text);
  if (field(query, "network") || !zx_truth(text)) {
    clearLocation();
    Value items = cached(zx_get(query, "parent"));
    if (zx_truth(items))
      zx_set(options, "value",
             zx_call(complete("serverMatches"), query, items));
    return;
  }
  Value path = resolve(zx_get(query, "prefix")),
        hidden = zx_get(query, "hidden");
  if (zxv_equal(zx_get(snapshot, "folder"), path) &&
      zxv_equal(zx_get(snapshot, "hidden"), hidden)) {
    zx_set(selection, "value", -1);
    zx_set(snapshot, "pending", "");
    if (!field(snapshot, "directory"))
      filterNames();
    return;
  }
  clearLocation();
  Value config =
      zx_props("sort", "name", "hidden", hidden, "watch", zx_bool(0));
  snapshot = zx_props("folder", path, "hidden", hidden, "directory",
                      zx_call(directory("directory_open"), path, config));
}
void acceptLocation(Value text) {
  clearLocation();
  write("editingLocation", zx_bool(0));
  if (zx_truth(text)) {
    Value query = request(text);
    if (field(query, "relative") || field(query, "remote"))
      openServerPath(text, query);
    else
      zx_call(store("openPath"), resolve(text));
  }
  zx_call(provider("./navigation.c", "focusFiles"));
}
Value locationKey(Value event) {
  if (field(event, "ctrlKey") || field(event, "altKey"))
    return zx_bool(0);
  Value key = zx_get(event, "key"), text = read("locationText");
  if (eq(key, "Escape") || eq(key, "Enter")) {
    int index = zx_number(highlighted());
    acceptLocation(eq(key, "Escape") ? zx("")
                   : index >= 0      ? zx_get(suggestions(), index)
                                     : text);
    return zx_bool(1);
  }
  int tabKey = eq(key, "Tab");
  if (!tabKey && !eq(key, "ArrowDown") && !eq(key, "ArrowUp"))
    return zx_bool(0);
  Value query = request(text),
        direction = tabKey && field(event, "shiftKey") ? zx("ArrowUp") : key;
  if (field(query, "network")) {
    if (!zx_length(suggestions()))
      updateLocation(text);
    if (!zx_length(suggestions()))
      return zx_bool(0);
    browse(direction);
    return zx_bool(1);
  }
  if (tabKey && !field(query, "remote") &&
      (eq(text, "~") || eq(text, ".") || eq(text, "..") || !zx_truth(text) ||
       zx_truth(zx_method(text, "endsWith", "/.")) ||
       zx_truth(zx_method(text, "endsWith", "/..")))) {
    Value path = resolve(text);
    clearLocation();
    replaceText(eq(path, "/") ? path : zx_join(path, "/"));
    return zx_bool(1);
  }
  if (!zx_length(suggestions()) && !field(snapshot, "directory"))
    updateLocation(text);
  if (field(snapshot, "directory"))
    zx_set(snapshot, "pending", direction);
  else
    browse(direction);
  return zx_bool(1);
}
