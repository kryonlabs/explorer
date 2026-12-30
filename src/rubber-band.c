#include <math.h>
#include <zx.h>

#define number_at(object, name) zx_number(zx_get(object, name))

/* Always recompute from the selection at press time so reversing a drag or
 * changing modifiers mid-gesture is reversible. Compact view is column-major. */
Value bandSelection(Value grid, Value start, Value end, Value initial, Value ctrl,
                    Value shift) {
  double x = number_at(end, "x"), y = number_at(end, "y");
  double left = fmin(number_at(start, "x"), x), top = fmin(number_at(start, "y"), y);
  double right = fmax(number_at(start, "x"), x) + 1,
         bottom = fmax(number_at(start, "y"), y) + 1;
  double width = number_at(grid, "width"), height = number_at(grid, "height");
  int rows = zx_truth(zx_get(grid, "rows")) ? number_at(grid, "rows") : 0;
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
    int touched = i >= first && i < limit &&
                  zx_truth(zx_call(hit, i, left, top, right - left, bottom - top));
    zx_set(selected, i, zx_bool(touched ? !toggle || !was_selected : was_selected));
    if (!touched) {
      continue;
    }
    double cx = ((rows ? i / per_line : i % per_line) + 0.5) * width;
    double cy = ((rows ? i % per_line : i / per_line) + 0.5) * height;
    double distance = fabs(cx - x) + fabs(cy - y);
    if (focus < 0 || distance < nearest) {
      focus = i;
      nearest = distance;
    }
  }
  return zx_props("selected", selected, "focus", focus, "left", left, "top", top,
                  "width", right - left, "height", bottom - top);
}
