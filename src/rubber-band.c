#include <math.h>
#include <zx.h>

#define number_at(object, name) zx_number(zx_get(object, name))

/* Always recompute from the selection at press time so reversing a drag or
 * changing modifiers mid-gesture is reversible. Compact view is column-major.
 */
Value bandSelection(Value grid, Value start, Value end, Value initial,
                    Value ctrl, Value shift) {
  double x = number_at(end, "x"), y = number_at(end, "y");
  double left = fmin(number_at(start, "x"), x),
         top = fmin(number_at(start, "y"), y);
  double right = fmax(number_at(start, "x"), x) + 1,
         bottom = fmax(number_at(start, "y"), y) + 1;
  double width = number_at(grid, "width"), height = number_at(grid, "height");
  int rows = zx_truth(zx_get(grid, "rows")) ? number_at(grid, "rows") : 0;
  double inset = zx_truth(zx_get(grid, "inset")) ? number_at(grid, "inset") : 0;
  int per_line = rows ? rows : number_at(grid, "columns");
  int first = floor(rows ? left / width : top / height) * per_line;
  int limit = ceil(rows ? right / width : bottom / height) * per_line;
  int focus = -1, count = zx_length(initial);
  double nearest = 0;
  int extend = zx_truth(ctrl) || zx_truth(shift),
      toggle = zx_truth(ctrl) && !zx_truth(shift);
  Value selected = zx_array(), hit = zx_get(grid, "hit");
  for (int i = 0; i < count; ++i) {
    int was_selected = extend && zx_truth(zx_get(initial, i));
    int touched =
        i >= first && i < limit &&
        zx_truth(zx_call(hit, i, left, top, right - left, bottom - top));
    zx_set(selected, i,
           zx_bool(touched ? !toggle || !was_selected : was_selected));
    if (!touched) {
      continue;
    }
    double cx = inset + ((rows ? i / per_line : i % per_line) + 0.5) * width;
    double cy = ((rows ? i % per_line : i / per_line) + 0.5) * height;
    double distance = fabs(cx - x) + fabs(cy - y);
    if (focus < 0 || distance < nearest) {
      focus = i;
      nearest = distance;
    }
  }
  return zx_props("selected", selected, "focus", focus, "left", left, "top",
                  top, "width", right - left, "height", bottom - top);
}

/* Rendering and scrolling use the same content coordinates. A retained pointer
 * can lie outside the pane even while the painted outline ends at its edge. */
Value bandEndpoint(Value area, Value list, Value pointer, Value start,
                   Value active) {
  double x = number_at(area, "x"), y = number_at(area, "y");
  x = fmax(x, fmin(number_at(pointer, "clientX"),
                   x + number_at(area, "width") - 1)) -
      number_at(list, "x");
  y = fmax(y, fmin(number_at(pointer, "clientY"),
                   y + number_at(area, "height") - 1)) -
      number_at(list, "y");
  if (!zx_truth(active) &&
      fabs(x - number_at(start, "x")) + fabs(y - number_at(start, "y")) < 5)
    return zxv_null();
  return zx_props("x", x, "y", y);
}

/* GTK adjustments limit the scroll position to the content minus one page.
 * The scroll provider accepts whole pixels, including at fractional zoom. */
int bandScrollTarget(Value area, Value list, Value pointer, Value horizontal) {
  int compact = zx_truth(horizontal);
  double origin = compact ? number_at(area, "x") : number_at(area, "y");
  double position = (compact ? number_at(pointer, "clientX")
                             : number_at(pointer, "clientY")) -
                    origin;
  double size = compact ? number_at(area, "width") : number_at(area, "height");
  double extent =
      compact ? number_at(list, "width") : number_at(list, "height");
  if (extent <= size || (position >= 0 && position < size))
    return -1;
  double offset =
      origin - (compact ? number_at(list, "x") : number_at(list, "y"));
  double delta = position < 0 ? position - 4 : position - size + 4;
  Value adjustment =
      zx_call(zx_import("ziran/gtk3/view.c", "gtk_adjustment_new"), offset, 0,
              extent, 4, size, size);
  zx_call(zx_import("ziran/gtk3/view.c", "gtk_adjustment_set_value"),
          adjustment, offset + fmax(-32, fmin(32, delta)));
  int target = floor(zx_number(zx_call(
      zx_import("ziran/gtk3/view.c", "gtk_adjustment_get_value"), adjustment)));
  return target == floor(offset) ? -1 : target;
}

/* A watch can publish a fresh array during a gesture. Only keep the snapshot
 * when every item still occupies its original position. */
static int same(Value a, Value b, const char *key) {
  return zxv_equal(zx_get(a, key), zx_get(b, key));
}
Value bandRowsMatch(Value before, Value after) {
  int count = zx_length(before);
  if (count != zx_length(after))
    return zx_bool(0);
  for (int i = 0; i < count; ++i) {
    Value a = zx_get(before, i), b = zx_get(after, i);
    if (!same(a, b, "id") || !same(a, b, "revision") || !same(a, b, "path") ||
        !same(a, b, "name") || !same(a, b, "kind"))
      return zx_bool(0);
  }
  return zx_bool(1);
}
