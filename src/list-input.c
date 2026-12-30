#include <zx.h>

#define flag(obj, field) zx_truth(zx_get(obj, field))
#define same(a, b, field) zxv_equal(zx_get(a, field), zx_get(b, field))

/* A pair ends on activation. Neither a third click nor a modified press can
 * complete a pair from another pane, tab or listing. */
Value listClick(Value previous, Value target, Value event, double now) {
  int plain = !flag(event, "altKey") && !flag(event, "ctrlKey") &&
              !flag(event, "shiftKey");
  int repeat = 0;
  if (plain && zx_truth(previous) && same(previous, target, "tab") &&
      same(previous, target, "pane") && same(previous, target, "path")) {
    double age = now - zx_number(zx_get(previous, "at"));
    repeat = age >= 0 && age < 500;
  }
  zx_set(target, "at", now);
  return zx_props("repeat", zx_bool(repeat), "next",
                  plain && !repeat ? target : zxv_null());
}

Value prefixExpired(Value state, Value tab, Value blocked, double now) {
  double age = now - zx_number(zx_get(state, "updated"));
  return zx_bool(zx_truth(blocked) || age < 0 || age >= 5000 ||
                 !same(state, tab, "id") || !same(state, tab, "cwd") ||
                 !same(state, tab, "searchQuery"));
}

static int same_item(Value a, Value b) {
  return zx_truth(a) && zx_truth(b) && same(a, b, "id") && same(a, b, "path") &&
         same(a, b, "uri") && same(a, b, "name");
}

static Value result(Value state, int consumed, int index) {
  Value out = zx_props("state", state, "consumed", zx_bool(consumed));
  if (index >= -1)
    zx_set(out, "index", index);
  return out;
}

/* Arrow keys scan in one direction without wrapping. Re-read live rows for
 * every key because a directory watch may change the item under the cursor. */
Value prefixKey(Value state, Value tab, Value event, Value rows, int focused,
                double now, Value searchKey) {
  Value key = zx_get(event, "key");
  if (zx_equal(key, "Shift"))
    return result(state, 0, -2);
  int plain = !flag(event, "ctrlKey") && !flag(event, "altKey");
  int active = zx_truth(state), step = 0;
  Value query = active ? zx_get(state, "query") : zx("");
  if (plain && active &&
      (zx_equal(key, "ArrowUp") || zx_equal(key, "ArrowDown")))
    step = zx_equal(key, "ArrowUp") ? -1 : 1;
  else if (plain && active && zx_equal(key, "Backspace")) {
    if (zx_length(query) == 1)
      return result(zxv_null(), 1, -1);
    query = zx_method(query, "slice", 0, -1);
  } else if (plain && zx_length(key) == 1 && !zx_equal(key, "/") &&
             !zx_equal(key, "~") && (!zx_equal(key, " ") || active)) {
    query = zx_join(query, key);
  } else {
    int consume =
        plain && active &&
        (zx_equal(key, "Escape") ||
         (zx_equal(key, "Enter") &&
          !same_item(zx_get(state, "matched"), zx_get(rows, focused))));
    return result(zxv_null(), consume, -2);
  }
  Value prefix = zx_call(searchKey, query, zx_bool(0), zx_bool(0));
  Value next =
      zx_props("query", query, "updated", now, "id", zx_get(tab, "id"), "cwd",
               zx_get(tab, "cwd"), "searchQuery", zx_get(tab, "searchQuery"));
  for (int i = step ? focused + step : 0; i >= 0 && i < zx_length(rows);
       i += step ? step : 1) {
    Value row = zx_get(rows, i);
    Value name =
        zx_call(searchKey, zx_get(row, "name"), zx_bool(0), zx_bool(0));
    if (zx_truth(zx_method(name, "startsWith", prefix))) {
      zx_set(next, "matched", row);
      zx_set(next, "hint", zx_join("Select by name · ", query));
      return result(next, 1, i);
    }
  }
  if (step) {
    zx_set(state, "updated", now);
    return result(state, 1, -2);
  }
  zx_set(next, "hint", zx_join("No match · ", query));
  return result(next, 1, -1);
}

/* Local and mounted rows share the same key map. Details reserves horizontal
 * arrows for its expandable tree. Ctrl+Page belongs to the tab strip. */
Value listKeyAction(Value event, Value mode) {
  Value key = zx_get(event, "key");
  int ctrl = flag(event, "ctrlKey"), shift = flag(event, "shiftKey");
  int page = zx_equal(key, "PageUp") || zx_equal(key, "PageDown");
  int details = zx_equal(mode, "list");
  if (flag(event, "altKey") || (ctrl && page)) return zx("pass");
  if (zx_equal(key, "ContextMenu") || (!ctrl && shift && zx_equal(key, "F10")))
    return zx("menu");
  if (zx_equal(key, "Enter")) return zx("open");
  if (zx_equal(key, " ")) return details && shift ? zx("consume") : zx("space");
  if (zx_equal(key, "ArrowLeft") || zx_equal(key, "ArrowRight")) {
    if (details) return ctrl || shift ? zx("pass") : zx("tree");
    return zx("move");
  }
  if (page || zx_equal(key, "Home") || zx_equal(key, "End") ||
      zx_equal(key, "ArrowUp") || zx_equal(key, "ArrowDown")) return zx("move");
  return zx("pass");
}
