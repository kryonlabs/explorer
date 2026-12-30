#include <math.h>
#include <zx.h>

static Value column(int id, int visible, double width) {
  return zx_props("id", id, "visible", zx_bool(visible), "width", width);
}

Value columnDefaults(void) {
  Value widths =
      zx_list(42, 16, 18, 24, 15, 20, 18, 32, 32, 14, 14, 24, 24, 10, 24, 24);
  Value rows = zx_array();
  for (int i = 0; i < zx_length(widths); ++i)
    zx_set(rows, i, column(i, i < 4, zx_number(zx_get(widths, i))));
  return rows;
}

/* Keep saved order when loading a layout from before additional metadata
 * columns were introduced. Name must always be visible and occur once. */
Value decodeColumns(Value text) {
  Value parsed = zxv_json_parse_safe(text), rows = zx_get(parsed, "value");
  Value defaults = columnDefaults();
  if (!zx_truth(zx_get(parsed, "ok")) || !zxv_is_array(rows))
    return defaults;
  int count = zx_length(rows), limit = zx_length(defaults);
  if (count != 9 && count != 14 && count != 15 && count != limit)
    return defaults;
  Value seen = zx_array();
  for (int i = 0; i < count; ++i) {
    Value row = zx_get(rows, i);
    if (zxv_value_type(row) != ZXV_OBJECT)
      return defaults;
    Value key = zx_get(row, "id"), size = zx_get(row, "width"),
          visible = zx_get(row, "visible");
    if (!zxv_is_number(key) || !zxv_is_number(size) ||
        (!zxv_equal(visible, zx_bool(1)) && !zxv_equal(visible, zx_bool(0))))
      return defaults;
    double id = zx_number(key), width = zx_number(size);
    if (id < 0 || id >= limit || id != floor(id) ||
        zx_truth(zx_get(seen, id)) || (id == 0 && !zx_truth(visible)) ||
        width < 6 || width > 80)
      return defaults;
    zx_set(seen, id, zx_bool(1));
  }
  for (int i = 0; i < limit; ++i)
    if (!zx_truth(zx_get(seen, i)))
      zx_method(rows, "push", zx_get(defaults, i));
  return rows;
}

Value editColumn(Value rows, int index, int move, double resize) {
  int to = index + move;
  if (index < 0 || index >= zx_length(rows) || to < 0 || to >= zx_length(rows))
    return rows;
  Value next = zx_method(rows, "slice", 0), row = zx_get(rows, index);
  if (move) {
    zx_set(next, index, zx_get(rows, to));
    zx_set(next, to, row);
  } else {
    int id = zx_number(zx_get(row, "id")),
        visible = zx_truth(zx_get(row, "visible"));
    double width = zx_number(zx_get(row, "width"));
    zx_set(next, index,
           column(id, resize ? visible : id == 0 || !visible,
                  fmax(6, fmin(80, width + resize))));
  }
  return next;
}

/* Clamp the shared edge against both cells, preserving their combined width.
 * Every motion is relative to the press, so reversing a drag loses no width. */
Value dragColumns(Value rows, int left, int right, double distance) {
  Value a = zx_get(rows, left), b = zx_get(rows, right);
  double x = zx_number(zx_get(a, "width")), y = zx_number(zx_get(b, "width"));
  double delta = fmax(fmax(6 - x, y - 80),
                      fmin(fmin(80 - x, y - 6), floor(distance + 0.5)));
  Value next = zx_method(rows, "slice", 0);
  zx_set(next, left, column(zx_number(zx_get(a, "id")), 1, x + delta));
  zx_set(next, right, column(zx_number(zx_get(b, "id")), 1, y - delta));
  return next;
}

Value columnLayout(Value rows, Value measured, double available) {
  int automatic = zx_truth(measured) && available > 20;
  double space = available - 20, total = 0;
  Value result = zx_array();
  for (int i = 0; i < zx_length(rows); ++i) {
    Value row = zx_get(rows, i);
    if (!zx_truth(zx_get(row, "visible")))
      continue;
    int id = zx_number(zx_get(row, "id"));
    double width = zx_number(zx_get(row, "width"));
    if (automatic) {
      Value size = zx_get(measured, id);
      width = fmin(space * 0.7, zx_truth(size) ? zx_number(size) : 96);
    }
    total += width;
    zx_method(result, "push", column(id, 1, width));
  }
  for (int i = 0; i < zx_length(result); ++i) {
    Value row = zx_get(result, i);
    double width = zx_number(zx_get(row, "width"));
    if (automatic && zx_number(zx_get(row, "id")) == 0 && space > total)
      width += space - total;
    zx_set(row, "width",
           width * 100 / (automatic ? fmax(space, total) : total));
  }
  return result;
}
