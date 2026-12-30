#include <math.h>
#include <zx.h>

/* Scrolling, keyboard movement, rubber bands and both row renderers must
 * agree on the number of items per line, even in a narrow split pane. */
Value listMetrics(Value mode, double available, int size, Value beside) {
  int icons = zx_equal(mode, "icons");
  int horizontal = zx_truth(beside);
  double width = fmax(104, size + (horizontal ? 160 : 80));
  // Thunar wraps the standard 64 px icon label at 128 px. The remaining
  // eight pixels belong to the column gap, independent of the artwork.
  if (icons && !horizontal && size == 64)
    width = 136;
  if (available > 0)
    width = fmin(width, available);
  /* Leave the trailing gutter free of cells. The default grid advances by
   * 136 px, with four columns at 723 px including the Places pane. */
  double usable = horizontal ? available : fmax(0, available - 8);
  int columns = icons ? fmax(1, floor(usable / width)) : 1;
  int icon = size;
  if (icons && available > 0) {
    int room = floor(available / columns) - (horizontal ? 160 : 48);
    icon = fmin(size, fmax(16, room));
  }
  int height =
      icons && !horizontal ? icon + (size == 64 ? 33 : 41) : fmax(22, icon + 8);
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

/* Translate a vertical wheel into column scrolling. Leave zoom, navigation
 * and primarily horizontal trackpad gestures to their own handlers. */
double compactWheelTarget(Value area, Value list, Value event) {
  double delta = zx_number(zx_get(event, "deltaY"));
  if (zx_truth(zx_get(event, "ctrlKey")) || zx_truth(zx_get(event, "altKey")) ||
      !delta || fabs(zx_number(zx_get(event, "deltaX"))) > fabs(delta))
    return -1;
  double page = zx_number(zx_get(area, "width"));
  double extent = zx_number(zx_get(list, "width"));
  if (page <= 0 || extent <= page)
    return -1;
  double offset = zx_number(zx_get(area, "x")) - zx_number(zx_get(list, "x"));
  Value adjustment =
      zx_call(zx_import("ziran/gtk3/view.c", "gtk_adjustment_new"),
              offset + delta, 0, extent, 1, page, page);
  double target = zx_number(zx_call(
      zx_import("ziran/gtk3/view.c", "gtk_adjustment_get_value"), adjustment));
  return target == offset ? -1 : target;
}
