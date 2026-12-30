#include <math.h>
#include <zx.h>

/* Scrolling, keyboard movement, rubber bands and both row renderers must
 * agree on the number of items per line, even in a narrow split pane. */
Value listMetrics(Value mode, double available, int size, Value beside) {
  int icons = zx_equal(mode, "icons");
  int horizontal = zx_truth(beside);
  double width = fmax(104, size + (horizontal ? 160 : 80));
  if (available > 0)
    width = fmin(width, available);
  int columns = icons ? fmax(1, floor(available / width)) : 1;
  int icon = size;
  if (icons && available > 0) {
    int room = floor(available / columns) - (horizontal ? 160 : 48);
    icon = fmin(size, fmax(16, room));
  }
  int height = icons && !horizontal ? icon + 41 : fmax(22, icon + 8);
  return zx_props("width", width, "columns", columns, "icon", icon, "height",
                  height, "mounted", fmax(48, size + 16));
}

Value compactMetrics(Value area, Value list, int chars, Value metrics) {
  double available = zx_number(zx_get(area, "width"));
  double height = zx_number(zx_get(area, "height"));
  double icon = zx_number(zx_get(metrics, "icon"));
  double row = zx_number(zx_get(metrics, "height"));
  double width = fmin(available, chars * 8 + icon + 24);
  double offset = 0;
  if (zx_truth(list))
    offset =
        fmax(0, zx_number(zx_get(area, "x")) - zx_number(zx_get(list, "x")));
  return zx_props("rows", fmax(1, floor((height - 16) / row)), "width", width,
                  "first", floor(offset / width), "end",
                  ceil((offset + available) / width));
}
