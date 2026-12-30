#include <zx.h>

#define get zx_get
#define set zx_set
#define eq(a, b) zxv_equal(a, zx(b))
#define push(a, v) zx_method(a, "push", v)
#define flag(o, k) zx_truth(get(o, k))
#define bits(o) ((int)zx_number(get(o, "emblems")))

static Value symbols(void) { return zx_list("★", "✓", "♥", "!"); }
static Value labels(void) {
  return zx_list("Favorite", "Done", "Loved", "Important");
}
static Value palette(void) {
  return zx_list("#1e293b", "#ffffff", "#b42318", "#176b43", "#2456aa",
                 "#ffe49a");
}
static int validColor(Value color) {
  if (!zxv_is_string(color))
    return 0;
  if (!zx_length(color))
    return 1;
  if (zx_length(color) != 7 || !eq(zx_method(color, "charAt", 0), "#"))
    return 0;
  for (int i = 1; i < 7; i++)
    if (zx_number(zx_method(zx("0123456789abcdefABCDEF"), "indexOf",
                            zx_method(color, "charAt", i))) < 0)
      return 0;
  return 1;
}
static int validColors(Value mark) {
  return validColor(get(mark, "foreground")) &&
         validColor(get(mark, "background"));
}
static Value mark(Value key, Value text, Value fill, int mask) {
  return zx_props("key", key, "foreground", text, "background", fill, "emblems",
                  mask);
}
// Only validated rows can reach inline styles. Preserve row order for other
// namespaces and let the last record for a given identity win in the index.
Value decodeMarks(Value input) {
  Value rows = zx_array(), index = zx_object();
  int badges = 0;
  if (zxv_is_array(input))
    for (int i = 0; i < zx_length(input); i++) {
      Value item = get(input, i);
      if (zxv_value_type(item) != ZXV_OBJECT)
        continue;
      Value key = get(item, "key"), mask = get(item, "emblems");
      if (!zxv_is_string(key) || !eq(zx_method(key, "charAt", 0), "[") ||
          !validColors(item) || !zxv_is_number(mask))
        continue;
      double n = zx_number(mask);
      if (!(n >= 0 && n <= 15) || n != (int)n)
        continue;
      Value previous = get(index, key);
      if (zx_truth(previous) && bits(previous))
        badges--;
      if (n)
        badges++;
      push(rows, item);
      set(index, key, item);
    }
  return zx_props("rows", rows, "index", index, "hasBadges",
                  zx_bool(badges > 0));
}
// Device/inode IDs survive renames and hard links. Providers without IDs
// use the full virtual path, including paths returned by recursive searches.
static Value identity(Value scope, Value id, Value path) {
  return zx_truth(id) ? zx_join(scope, "i:", id) : zx_join(scope, "p:", path);
}
static Value lookup(Value index, Value key) {
  Value found = get(index, key);
  return zx_truth(found) ? found : mark(zx(""), zx(""), zx(""), 0);
}
Value lookupMark(Value index, Value scope, Value id, Value path) {
  return lookup(index, identity(scope, id, path));
}
Value markStyle(Value text, Value fill) {
  return zx_join(zx_truth(text) ? zx_join("color:", text, ";") : zx(""),
                 zx_truth(fill) ? zx_join("background:", fill, ";") : zx(""));
}
Value emblemText(Value mask, Value accessible) {
  Value names = zx_truth(accessible) ? labels() : symbols(), result = zx("");
  int value = zx_number(mask);
  for (int i = 0; i < 4; i++)
    if (value & (1 << i))
      result = zx_join(result, zx_truth(accessible) ? ", " : "", get(names, i));
  return result;
}
// Recheck replaced directories even when the bookmark list hasn't changed.
// Return the next bounded set of local paths for the filesystem provider.
Value badgeBatch(Value cache, Value time, Value restart, Value hasBadges,
                 Value places, Value bookmarks) {
  Value paths = get(cache, "paths"), batch = zx_array();
  int cursor = zx_number(get(cache, "cursor"));
  if (zx_truth(restart) ||
      (cursor >= zx_length(paths) &&
       zx_number(time) - zx_number(get(cache, "time")) >= 5000)) {
    cursor = 0;
    paths = zx_array();
    set(cache, "time", time);
    if (zx_truth(hasBadges)) {
      for (int i = 0; i < zx_length(places); i++)
        push(paths, get(get(places, i), "path"));
      for (int i = 0; i < zx_length(bookmarks); i++)
        push(paths, get(bookmarks, i));
    }
    set(cache, "paths", paths);
  }
  for (int i = 0; i < 4 && cursor < zx_length(paths); i++) {
    Value path = get(paths, cursor);
    cursor++;
    if (eq(zx_method(path, "charAt", 0), "/"))
      push(batch, path);
  }
  set(cache, "cursor", cursor);
  return batch;
}
Value beginMarks(Value index, Value scope, Value items, Value paths) {
  Value keys = zx_array(), first = get(items, 0),
        initial = lookupMark(index, scope, get(first, "id"), get(paths, 0));
  int text = 0, fill = 0, mixed = 0, n = zx_length(items);
  for (int i = 0; i < n; i++) {
    Value key = identity(scope, get(get(items, i), "id"), get(paths, i)),
          item = lookup(index, key);
    push(keys, key);
    text |= !eq(get(initial, "foreground"), get(item, "foreground"));
    fill |= !eq(get(initial, "background"), get(item, "background"));
    mixed |= bits(initial) ^ bits(item);
  }
  return zx_props("keys", keys, "caption",
                  n > 1 ? zx_join(zx_text(zx(n)), " items")
                        : get(first, "name"),
                  "keepText", zx_bool(text), "keepFill", zx_bool(fill),
                  "foreground", text ? zx("") : get(initial, "foreground"),
                  "background", fill ? zx("") : get(initial, "background"),
                  "mixed", mixed, "emblems", bits(initial) & ~mixed);
}
// Merge against freshly read storage, preserving each untouched mixed field.
Value mergeMarks(Value data, Value draft) {
  Value next = zx_array(), changed = zx_object(), keys = get(draft, "keys"),
        rows = get(data, "rows");
  if (!validColors(draft))
    return zx_null();
  for (int i = 0; i < zx_length(keys); i++) {
    Value key = get(keys, i);
    if (flag(changed, key))
      continue;
    set(changed, key, zx_bool(1));
    Value old = lookup(get(data, "index"), key),
          text = get(flag(draft, "keepText") ? old : draft, "foreground"),
          fill = get(flag(draft, "keepFill") ? old : draft, "background");
    int mask = (bits(old) & (int)zx_number(get(draft, "mixed"))) | bits(draft);
    if (zx_truth(text) || zx_truth(fill) || mask)
      push(next, mark(key, text, fill, mask));
  }
  for (int i = 0; i < zx_length(rows); i++) {
    Value item = get(rows, i);
    if (!flag(changed, get(item, "key")))
      push(next, item);
  }
  return next;
}
#include "marks-view.h"
