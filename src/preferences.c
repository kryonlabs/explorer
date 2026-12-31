#include <math.h>
#include <zx.h>

#define host(key) zx_get(provider, key)
#define read(signal) zx_get(signal, "value")
#define write(signal, v) zx_set(signal, "value", v)
#define setting(key) zx_get(settings, key)
#define get(key) read(setting(key))
#define put(key, v) write(setting(key), v)
#define flag(key) zx_truth(get(key))
#define eq(v, s) zxv_equal(v, zx(s))
#define same(a, b, key) zxv_equal(zx_get(a, key), zx_get(b, key))
#define push(list, item) zx_method(list, "push", item)
#define tabNow() zx_call(host("currentTab"))
#define FOLDER_LIMIT 128

static Value provider, settings, history;
static int initialized;
#define state(key) zx_get(history, key)
#define remember(key, v) zx_set(history, key, v)

static Value sidebarSizes(void) {
  return zx_list(16, 20, 24, 32, 40, 48, 64, 96, 128, 160, 192, 256, 512, 1024);
}
// Limits are stored in MiB. 2^44 MiB covers every unsigned 64-bit file size
// while keeping Unlimited a finite JSON number for the shared image model.
#define UNLIMITED_MIB 17592186044416.0
static Value thumbnailLimits(void) {
  return zx_list(0.5, 1, 4, 10, 16, 32, 100, 1024, 10240, UNLIMITED_MIB);
}
#define HOVER_MAX 2000
#define HOVER_STEP 100
static Value viewChoices(void) {
  return zx_list("last", "icons", "list", "compact");
}
static int indexOf(Value list, Value item) {
  return zx_number(zx_method(list, "indexOf", item));
}
static int boolean(Value v) {
  return zxv_equal(v, zx_bool(1)) || zxv_equal(v, zx_bool(0));
}
static int inRange(Value v, int count) {
  if (!zxv_is_number(v))
    return 0;
  double n = zx_number(v);
  return n >= 0 && n < count && floor(n) == n;
}
static int validZoom(Value v) {
  return inRange(v, zx_number(host("zoomCount")));
}
static int modeIndex(Value mode) {
  return eq(mode, "icons") ? 0 : eq(mode, "list") ? 1 : 2;
}
static int valid(Value view) {
  if (zxv_value_type(view) != ZXV_OBJECT ||
      indexOf(viewChoices(), zx_get(view, "viewMode")) < 1)
    return 0;
  Value modes =
      zx_list("name", "type", "modified", "deleted", "created", "accessed",
              "changed", "extension", "permissions", "owner", "group", "links",
              "location", "original", "size");
  return indexOf(modes, zx_get(view, "sortMode")) >= 0 &&
         boolean(zx_get(view, "sortReverse")) &&
         boolean(zx_get(view, "showHidden")) && validZoom(zx_get(view, "zoom"));
}
// Keep cursors, history and selections out of the saved profile.
static Value snapshot(Value tab) {
  Value levels = zx_method(host("zoomDefaults"), "slice", 0),
        saved = zx_get(tab, "zoomLevels"), mode = zx_get(tab, "viewMode"),
        zoom = zx_get(tab, "zoom");
  if (zxv_is_array(saved) && zx_length(saved) == 3)
    for (int i = 0; i < 3; i++)
      if (validZoom(zx_get(saved, i)))
        zx_set(levels, i, zx_get(saved, i));
  zx_set(levels, modeIndex(mode), zoom);
  return zx_props("viewMode", mode, "sortMode", zx_get(tab, "sortMode"),
                  "sortReverse", zx_get(tab, "sortReverse"), "showHidden",
                  zx_get(tab, "showHidden"), "zoomLevels", levels, "zoom",
                  zoom);
}
static Value chromeKey(void) {
  return zxv_json_stringify(
      zx_list(get("sidebar"), get("menubar"), get("statusbar"), get("places"),
              read(host("hiddenDevices")), get("statusFields"),
              get("locationBar"), get("tree"), get("recursive"),
              get("recursiveServer"), get("matchAccents"), get("matchCase")));
}
Value encodePreferences(void) {
  Value saved = zx_object(), keys = zxv_keys(settings);
  for (int i = 0; i < zx_length(keys); i++) {
    Value key = zx_get(keys, i);
    zx_set(saved, key, get(key));
  }
  zx_set(saved, "zoomVersion", 2);
  zx_set(saved, "folders", state("folders"));
  zx_set(saved, "defaults", state("defaults"));
  zx_set(saved, "hiddenDevices",
         zx_call(host("savedDeviceKeys"), read(host("hiddenDevices"))));
  remember("chrome", chromeKey());
  return zxv_json_stringify(saved);
}
static void save(void) {
  zx_call(host("write"), "preferences", encodePreferences());
}
void saveSplitRatio(void) {
  zx_call(host("write"), "split-ratio", zx_text(read(host("splitRatio"))));
}
static int selectedHidden(Value tab) {
  Value path = zx_get(tab, "cwd"), entries = zx_get(tab, "entries"),
        selected = zx_get(tab, "selected"), names = zxv_undefined();
  if (zx_truth(zx_method(path, "startsWith", "/")))
    names = zx_call(host("hiddenNames"), path);
  for (int i = 0; i < zx_length(entries); i++) {
    if (!zx_truth(zx_get(selected, i)))
      continue;
    Value item = zx_get(entries, i);
    if (zx_truth(zx_call(host("isHidden"), zx_get(item, "name"),
                         zx_bool(eq(zx_get(item, "kind"), "file")), names)))
      return 1;
  }
  return 0;
}
static void restoreView(Value tab, Value view, int refresh) {
  Value list = zx_method(read(host("tabs")), "slice", 0), next = zx_object();
  // Only replace the view fields. Directory cursors and selections stay live.
  for (int source = 0; source < 2; source++) {
    Value obj = source ? view : tab, keys = zxv_keys(obj);
    for (int i = 0; i < zx_length(keys); i++) {
      Value key = zx_get(keys, i);
      zx_set(next, key, zx_get(obj, key));
    }
  }
  zx_set(list, read(host("active")), next);
  write(host("tabs"), list);
  Value mode = zx_get(view, "viewMode"), branches = zx_get(tab, "branches");
  if (zx_truth(mode) && !eq(mode, "list") && zx_truth(branches) &&
      zx_length(branches))
    zx_call(host("setViewMode"), mode);
  if (refresh)
    zx_call(host("reload"));
}
static void reorderPane(void) {
  Value list = read(host("tabs")), next = zx_array();
  for (int i = 0; i < zx_length(list); i++)
    push(next, zx_call(host("orderResults"), zx_get(list, i)));
  write(host("tabs"), next);
}
static void reorder(void) {
  Value pane = read(host("activePane"));
  reorderPane();
  if (zx_truth(read(host("split")))) {
    zx_call(host("activatePane"), 1 - zx_number(pane));
    reorderPane();
    zx_call(host("activatePane"), pane);
  }
}
static int folderIndex(Value path) {
  Value folders = state("folders");
  for (int i = 0; i < zx_length(folders); i++)
    if (zxv_equal(zx_get(zx_get(folders, i), "path"), path))
      return i;
  return -1;
}
static void updateFolders(Value path, Value view) {
  Value folders = state("folders"), next = zx_array();
  if (zx_truth(view))
    push(next, zx_props("path", path, "view", view));
  for (int i = 0; i < zx_length(folders) && zx_length(next) < FOLDER_LIMIT;
       i++) {
    Value item = zx_get(folders, i);
    if (!zxv_equal(zx_get(item, "path"), path))
      push(next, item);
  }
  remember("folders", next);
}
static int restore(Value tab, int boot) {
  Value path = zx_get(tab, "cwd"), view = state("defaults");
  remember("lastTab", zx_get(tab, "id"));
  remember("lastPath", path);
  // A fixed startup view must not override a live tab's mode or zoom.
  int live = !boot && !flag("remember");
  Value mode = live ? zx_get(tab, "viewMode") : get("defaultView");
  if (!eq(mode, "last") && !zxv_equal(mode, zx_get(view, "viewMode"))) {
    view = snapshot(view);
    zx_set(view, "viewMode", mode);
    zx_set(view, "zoom", zx_get(zx_get(view, "zoomLevels"), modeIndex(mode)));
    if (live) {
      remember("defaults", view);
      save();
    }
  }
  int index = flag("remember") ? folderIndex(path) : -1;
  if (index >= 0)
    view = zx_get(zx_get(state("folders"), index), "view");
  if (!zx_truth(zx_get(view, "showHidden")) &&
      zx_truth(zx_get(tab, "showHidden")) && selectedHidden(tab)) {
    view = snapshot(view);
    zx_set(view, "showHidden", zx_bool(1));
  }
  remember("previous", view);
  int refresh = !same(tab, view, "sortMode") ||
                !same(tab, view, "sortReverse") ||
                !same(tab, view, "showHidden");
  if (!refresh && same(tab, view, "viewMode") && same(tab, view, "zoom")) {
    int match = 1;
    for (int i = 0; i < 3; i++)
      if (!same(zx_get(tab, "zoomLevels"), zx_get(view, "zoomLevels"), i))
        match = 0;
    if (match)
      return 0;
  }
  restoreView(tab, view, refresh && !boot);
  return 1;
}
Value tickPreferences(void) {
  if (!zxv_equal(chromeKey(), state("chrome")))
    save();
  Value tab = tabNow(), previous = state("previous"), path = zx_get(tab, "cwd");
  if (zx_truth(zx_get(tab, "searching")))
    return zx_bool(0);
  if (!zxv_equal(zx_get(tab, "id"), state("lastTab")) ||
      !zxv_equal(path, state("lastPath")))
    return zx_bool(restore(tab, 0));
  if (same(previous, tab, "viewMode") && same(previous, tab, "sortMode") &&
      same(previous, tab, "showHidden") && same(previous, tab, "sortReverse") &&
      same(previous, tab, "zoom"))
    return zx_bool(0);
  Value view = snapshot(tab);
  remember("previous", view);
  if (flag("remember"))
    updateFolders(path, view);
  else
    remember("defaults", view);
  save();
  return zx_bool(0);
}
Value hasFolderSettings(void) {
  if (!initialized)
    return zx_bool(0);
  Value tab = tabNow();
  return zx_bool(flag("remember") && !zx_truth(zx_get(tab, "searching")) &&
                 folderIndex(zx_get(tab, "cwd")) >= 0);
}
void clearFolderSettings(void) {
  if (!zx_truth(hasFolderSettings()))
    return;
  Value tab = tabNow();
  updateFolders(zx_get(tab, "cwd"), zx_null());
  restore(tab, 0);
  save();
}

static void flags(Value saved, Value names, int initial) {
  for (int i = 0; i < zx_length(names); i++) {
    Value name = zx_get(names, i), value = zx_get(saved, name);
    put(name, boolean(value) ? value : zx_bool(initial));
  }
}
static void choices(Value saved, Value key, Value options, Value fallback) {
  Value value = zx_get(saved, key);
  put(key, indexOf(options, value) >= 0 ? value : fallback);
}
static void visibility(Value saved, Value key, int places) {
  Value values = zx_get(saved, key), old = get(key), next = zx_array();
  if (!zxv_is_array(values))
    return;
  for (int i = 0; i < zx_length(old); i++) {
    Value value = zx_get(values, i);
    push(next, boolean(value) ? value : places ? zx_bool(1) : zx_get(old, i));
  }
  put(key, next);
}
// The original 18-step scale used different pixel sizes for each mode.
// Convert a saved index once, keeping the old normal setting normal.
static Value oldLevel(Value level, int mode) {
  if (!inRange(level, 18))
    return zxv_undefined();
  if (eq(level, 6))
    return zx_get(host("zoomDefaults"), mode);
  Value map =
      mode == 0
          ? zx_list(0, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 6, 7, 8, 9, 10, 11)
          : zx_list(0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 4, 5, 5, 6);
  return zx_get(map, level);
}
static void upgradeZoom(Value saved, Value view) {
  if (!zxv_equal(zx_get(saved, "zoomVersion"), zxv_undefined()) ||
      zxv_value_type(view) != ZXV_OBJECT)
    return;
  Value levels = zx_get(view, "zoomLevels");
  if (zxv_is_array(levels) && zx_length(levels) == 3)
    for (int i = 0; i < 3; i++)
      zx_set(levels, i, oldLevel(zx_get(levels, i), i));
  zx_set(view, "zoom",
         oldLevel(zx_get(view, "zoom"), modeIndex(zx_get(view, "viewMode"))));
}
static void decode(Value saved) {
  Value defaults = zx_get(saved, "defaults");
  upgradeZoom(saved, defaults);
  if (valid(defaults))
    remember("defaults", snapshot(defaults));
  flags(saved,
        zx_list("binary", "sensitive", "serverThumbnails", "reopen",
                "stackPanes", "fullTabPaths", "middleWindow", "wheelHistory",
                "alwaysTabs", "startSplit", "preferTabs", "fullTitle",
                "askScripts", "verifyCopies", "includePermissionContents",
                "verifyServerCopies", "confirmClose", "smallToolbar",
                "folderCounts", "serverFolderCounts", "frameThumbnails",
                "treeLines", "confirmTrash", "matchCase", "matchAccents",
                "singleClick", "beside", "automount", "tree"),
        0);
  flags(saved,
        zx_list("thumbnails", "shortcutEmblems", "emblems", "highlights",
                "middleClose", "focusOpenedTabs", "wheelZoomEnabled",
                "titleSuffix", "changeWindowIcon", "showDelete",
                "launcherNames", "treeEmblems", "recursive", "expandable",
                "foldersFirst", "remember", "sidebar", "menubar", "statusbar"),
        1);
  Value date = zx_get(saved, "date"), custom = zx_get(saved, "customDate");
  put("date", inRange(date, zx_length(host("dateStyles"))) ? date : zx(0));
  if (zxv_is_string(custom) && zx_length(custom) <= 128)
    put("customDate", custom);
  choices(saved, zx("thumbnailLimit"), thumbnailLimits(), zx(32));
  choices(saved, zx("intermediateMode"), zx_list(0, 1, 2), zx(0));
  choices(saved, zx("copyMode"), zx_list(0, 1, 2, 3, 4),
          zx(zxv_equal(zx_get(saved, "concurrentCopies"), zx_bool(1)) ? 1 : 0));
  choices(saved, zx("templatePageSize"), zx_list(20, 50, 100, 200), zx(50));
  choices(saved, zx("compactChars"), zx_list(12, 20, 32, 48), zx(20));
  choices(saved, zx("placeSize"), sidebarSizes(), get("placeSize"));
  choices(saved, zx("treeSize"), sidebarSizes(), get("treeSize"));
  Value hover = zx_get(saved, "hover");
  put("hover", inRange(hover, HOVER_MAX + 1) ? hover : zx(0));
  choices(saved, zx("defaultView"), viewChoices(), zx("last"));
  int icons = zx_truth(zx_get(zx_call(host("desktopCapabilities")), "icons"));
  put("symbolicToolbar",
      zx_bool(icons &&
              zxv_equal(zx_get(saved, "symbolicToolbar"), zx_bool(1))));
  put("symbolicSidebar",
      zx_bool(icons &&
              zxv_equal(zx_get(saved, "symbolicSidebar"), zx_bool(1))));
  put("volumeManager",
      zx_bool(!flag("automount") &&
              zxv_equal(zx_get(saved, "volumeManager"), zx_bool(1))));
  Value recursive = zx_get(saved, "recursiveServer");
  put("recursiveServer", boolean(recursive) ? recursive : get("recursive"));
  Value limit = zx_get(saved, "undoLimit");
  if (zxv_is_number(limit))
    zx_call(host("setUndoLimit"), limit);
  Value devices = zx_get(saved, "hiddenDevices");
  if (zxv_is_array(devices))
    write(host("hiddenDevices"), zx_call(host("savedDeviceKeys"), devices));
  visibility(saved, zx("places"), 1);
  visibility(saved, zx("statusFields"), 0);
  Value bar = zx_get(saved, "locationBar");
  int legacy = zxv_equal(bar, zxv_undefined()) &&
               zxv_equal(zx_get(saved, "pathbar"), zx_bool(1));
  put("locationBar", eq(bar, "hidden")              ? zx("hidden")
                     : eq(bar, "buttons") || legacy ? zx("buttons")
                                                    : zx("entry"));
  Value folders = zx_get(saved, "folders");
  if (!zxv_is_array(folders))
    return;
  for (int i = 0; i < zx_length(folders) && i < FOLDER_LIMIT; i++) {
    Value item = zx_get(folders, i);
    if (zxv_value_type(item) != ZXV_OBJECT)
      continue;
    Value path = zx_get(item, "path"), view = zx_get(item, "view");
    upgradeZoom(saved, view);
    if (zxv_is_string(path) && zx_truth(zx_method(path, "startsWith", "/")) &&
        valid(view))
      push(state("folders"), zx_props("path", path, "view", snapshot(view)));
  }
}
void loadPreferences(Value bindings) {
  provider = bindings;
  zx_call(host("loadActions"));
  zx_call(host("loadShortcuts"), read(host("actions")));
  zx_call(host("loadToolbar"));
  Value text = zx_call(host("read"), "preferences", "{}");
  double ratio = zx_number(zx_call(host("read"), "split-ratio", "50"));
  initialized = 1;
  settings = host("settings");
  history = zx_props("folders", zx_array(), "defaults", snapshot(tabNow()));
  if (ratio >= 25 && ratio <= 75)
    write(host("splitRatio"), floor(ratio));
  Value parsed = zxv_json_parse_safe(text), saved = zx_get(parsed, "value");
  if (zx_truth(zx_get(parsed, "ok")) && zxv_value_type(saved) == ZXV_OBJECT)
    decode(saved);
  remember("chrome", chromeKey());
  restore(tabNow(), 1);
}

#include "preferences-view.h"
