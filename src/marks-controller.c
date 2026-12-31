#include "controller.h"
#define core(name) zx_import("./marks.c", name)
#define store(name) zx_import("./store-core.c", name)
#define read(key) get(get(state, key), "value")
#define write(key, v) set(get(state, key), "value", v)
static Value state;
static Value statEntry(Value path) {
  Value result =
      call(zx_import("ziran/namespace/filesystem.c", "filesystem_request"),
           props("action", str("stat"), "path", path));
  return zx_truth(get(result, "ok")) ? get(result, "entry") : zxv_undefined();
}
static Value readMarks(void) {
  Value parsed = zxv_json_parse_safe(
      zxv_read_data(str("explorer"), str("marks"), str("[]")));
  return call(core("decodeMarks"), get(parsed, "value"));
}
Value initializeMarks(void) {
  if (zx_truth(state))
    return state;
  Value root = statEntry(str("/")),
        id = zx_truth(root) ? get(root, "id") : str(""),
        env = call(zx_import("ziran/process/command.c", "zx_command_env"),
                   str("ZX_NAMESPACE_ROOT"));
  state = props("scope", zxv_json_stringify(listOf(env, id)), "root", id,
                "marks", zx_signal(readMarks()), "shortcutEmblems",
                zx_signal(zx_bool(1)), "marksOpen", zx_signal(zx_bool(0)),
                "draft", zx_signal(zxv_undefined()));
  set(state, "cache",
      props("cursor", num(0), "time", num(-10000), "paths", array()));
  set(state, "badges", object());
  return state;
}
Value markValue(Value key) { return get(initializeMarks(), key); }
static Value lookup(Value id, Value path) {
  return call(core("lookupMark"), get(read("marks"), "index"),
              get(state, "scope"), id, path);
}
Value fileMark(Value entry, Value path) {
  return lookup(get(entry, "id"), path);
}
Value treeMark(Value path, Value id) {
  return get(lookup(zxv_equal(path, str("/")) && zx_truth(get(state, "root"))
                        ? get(state, "root")
                        : id,
                    path),
             "emblems");
}
Value shortcutBadge(Value path) {
  Value bits = get(get(state, "badges"), path);
  return zx_truth(read("shortcutEmblems")) && zx_truth(bits)
             ? call(core("emblemText"), bits, zx_bool(0))
             : str("");
}
Value refreshBadges(Value time, Value places, Value bookmarks) {
  if (!zx_truth(read("shortcutEmblems")))
    return zx_bool(0);
  Value marks = read("marks"), cache = get(state, "cache"),
        badges = get(state, "badges");
  int restart = !zxv_equal(get(state, "checked"), marks) ||
                !zxv_equal(get(state, "bookmarks"), bookmarks);
  set(state, "checked", marks);
  set(state, "bookmarks", bookmarks);
  Value paths = call(core("badgeBatch"), cache, time, zx_bool(restart),
                     get(marks, "hasBadges"), places, bookmarks);
  if (!zx_length(get(cache, "paths"))) {
    if (!zx_length(zxv_keys(badges)))
      return zx_bool(0);
    set(state, "badges", object());
    return zx_bool(1);
  }
  int changed = 0;
  for (int i = 0; i < zx_length(paths); i++) {
    Value path = get(paths, num(i)), entry = statEntry(path),
          bits =
              zx_truth(entry) ? get(fileMark(entry, path), "emblems") : num(0),
          old = get(badges, path);
    if (!zxv_equal(zx_truth(old) ? old : num(0), bits)) {
      set(badges, path, bits);
      changed = 1;
    }
  }
  return zx_bool(changed);
}
void openMarks(Value items) {
  if (!zx_truth(items))
    items = call(store("targets"));
  if (!zx_length(items))
    return;
  Value tab = call(store("currentTab")), paths = array(), marks = readMarks();
  write("marks", marks);
  for (int i = 0; i < zx_length(items); i++)
    method(paths, "push", call(store("entryPath"), tab, get(items, num(i))));
  write("draft", call(core("beginMarks"), get(marks, "index"),
                      get(state, "scope"), items, paths));
  write("marksOpen", zx_bool(1));
}
static void closeMarks(void) {
  write("draft", zxv_undefined());
  write("marksOpen", zx_bool(0));
  call(zx_import("./navigation.c", "focusFiles"));
}
static void apply(void) {
  if (!zx_truth(read("draft")))
    return;
  Value rows = call(core("mergeMarks"), readMarks(), read("draft"));
  if (!zx_truth(rows))
    return;
  zxv_write_data(str("explorer"), str("marks"), zxv_json_stringify(rows));
  write("marks", call(core("decodeMarks"), rows));
  closeMarks();
}
static void refresh(void) {
  Value draft = read("draft");
  if (zx_truth(draft)) {
    Value next = object(), keys = zxv_keys(draft);
    for (int i = 0; i < zx_length(keys); i++) {
      Value key = get(keys, num(i));
      set(next, key, get(draft, key));
    }
    write("draft", next);
  }
}
static Value opened(void) { return read("marksOpen"); }
Value MarksDialog(void) {
  if (!zx_truth(opened()) || !zx_truth(read("draft")))
    return zxv_null();
  return call(core("marksView"),
              props("draft", read("draft"), "open", zxv_callback(opened),
                    "refresh", zxv_callback(refresh), "close",
                    zxv_callback(closeMarks), "apply", zxv_callback(apply)));
}
