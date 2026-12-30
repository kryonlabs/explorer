#include <zx.h>

/* Local listings store dense flags. Mounted listings key selections by URI so
 * a server refresh can reorder rows. Both use the same modifier semantics. */
enum Action { CLEAR, ALL, INVERT, FOCUS, ROW, TOGGLE, EXTEND };
static enum Action action(Value mode, Value ctrl, Value shift) {
  if (zx_equal(mode, "all"))
    return ALL;
  if (zx_equal(mode, "invert"))
    return INVERT;
  if (zx_equal(mode, "focus"))
    return FOCUS;
  if (!zx_equal(mode, "row"))
    return CLEAR;
  if (!zx_truth(ctrl))
    return ROW;
  return zx_truth(shift) ? EXTEND : TOGGLE;
}
static int mark(enum Action op, int was, int row, int index, int anchor) {
  if (op == ALL)
    return 1;
  if (op == CLEAR)
    return 0;
  if (op == INVERT)
    return !was;
  if (op == FOCUS)
    return was;
  if (op == TOGGLE)
    return row == index ? !was : was;
  return (op == EXTEND && was) || (row >= anchor && row <= index) ||
         (row >= index && row <= anchor);
}

Value localSelection(Value before, Value mode, int index, Value ctrl,
                     Value shift) {
  Value old = zx_get(before, "selected");
  int count = zx_length(old);
  int anchor = zx_number(zx_get(before, "anchor"));
  int focus = zx_number(zx_get(before, "focus"));
  enum Action op = action(mode, ctrl, shift);
  if (op == CLEAR)
    anchor = -1;
  if (op == FOCUS) {
    /* Ctrl+arrows move the cursor alone. Only Details preserves the anchor. */
    if (!zx_equal(zx_get(before, "viewMode"), "list"))
      anchor = index;
    return zx_props("selected", old, "focus", index, "anchor", anchor);
  }
  if (op == ROW || op == TOGGLE || op == EXTEND) {
    if (!zx_truth(shift))
      anchor = index;
    else if (anchor < 0)
      anchor = focus;
    focus = index;
  }
  Value selected = zx_array();
  for (int i = 0; i < count; ++i)
    zx_set(selected, i,
           zx_bool(mark(op, zx_truth(zx_get(old, i)), i, index, anchor)));
  return zx_props("selected", selected, "focus", focus, "anchor", anchor);
}

static Value uri_at(Value rows, int index) {
  return zx_get(zx_get(rows, index), "uri");
}
Value remoteSelection(Value rows, Value before, Value details, Value mode,
                      int index, Value ctrl, Value shift) {
  enum Action op = action(mode, ctrl, shift);
  Value old = zx_truth(before) ? zx_get(before, "selected") : zx_object();
  Value focus = index >= 0         ? uri_at(rows, index)
                : zx_truth(before) ? zx_get(before, "focus")
                                   : zx("");
  int keep = op == FOCUS ? zx_truth(details) : zx_truth(shift);
  Value anchor = keep && zx_truth(before) ? zx_get(before, "anchor") : focus;
  int start = -1, count = zx_length(rows);
  for (int i = 0; i < count; ++i) {
    if (zxv_equal(uri_at(rows, i), anchor)) {
      start = i;
      break;
    }
  }
  if (start < 0) {
    start = index;
    anchor = focus;
  }
  Value selected = zx_object();
  for (int i = 0; i < count; ++i) {
    Value uri = uri_at(rows, i);
    if (mark(op, zx_truth(zx_get(old, uri)), i, index, start))
      zx_set(selected, uri, zx_bool(1));
  }
  return zx_props("selected", selected, "focus", focus, "anchor", anchor);
}
