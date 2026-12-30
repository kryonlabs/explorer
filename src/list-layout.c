#include <math.h>
#include <zx.h>

/* Scrolling, keyboard movement, rubber bands and both row renderers must
 * agree on the number of items per line, even in a narrow split pane. */
Value listMetrics(Value mode, double available, int size, Value beside) {
  int icons = zx_equal(mode, "icons");
  int horizontal = zx_truth(beside);
  // ExoIconView uses the label wrap width plus spacing. A large picture
  // spans whole columns, excluding the last inter-column gap.
  double width = size + 160;
  int inset = 0;
  if (icons && !horizontal) {
    int wrap = size <= 16   ? 48
               : size <= 24 ? 64
               : size <= 32 ? 72
               : size <= 48 ? 112
                            : 128;
    int span = (size + wrap - 1) / wrap;
    width = span * (wrap + 6) + 2;
    inset = size <= 64    ? 0
            : size <= 96  ? 2
            : size <= 128 ? 7
            : size <= 160 ? 9
            : size <= 192 ? 12
            : size <= 256 ? 15
            : size <= 512 ? 17
                          : 37;
  }
  if (available > 0) {
    width = fmin(width, available);
    // A single oversized cell still needs all available space.
    inset = fmin(inset, floor((available - width) / 2));
  }
  /* Leave the trailing gutter free of cells. The default grid advances by
   * 136 px, with four columns at 723 px including the Places pane. */
  double usable = horizontal ? available : fmax(0, available - 8 - 2 * inset);
  int columns = icons ? fmax(1, floor(usable / width)) : 1;
  int icon = size;
  if (icons && available > 0) {
    int room = floor(width) - (horizontal ? 160 : 8);
    icon = fmin(size, fmax(16, room));
  }
  // The 24 px Details artwork has two pixels of padding per side.
  int height = icons && !horizontal     ? icon + 33
               : zx_equal(mode, "list") ? fmax(22, icon + 4)
                                        : fmax(24, icon + 8);
  return zx_props("width", width, "columns", columns, "icon", icon, "height",
                  height, "mounted", fmax(48, size + 16), "inset", inset);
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
