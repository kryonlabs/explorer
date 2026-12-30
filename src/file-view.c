#include <zx.h>

/* The view allocates the whole row for layout and keyboard focus. Only the
 * rendered icon and label own pointer hits. Use the same nodes for local
 * files and mounted folders, including ellipsized and decorated names. */
static Value cell_id(Value prefix, int pane, int index) {
  return zx_join(prefix, zx_text(pane), "-", zx_text(index));
}

Value file_art(int pane, int index, int width, int height, Value picture,
               Value badges) {
  Value children = zx_list(picture);
  if (zx_truth(badges)) {
    zx_set(
        children, 1,
        zx_element("span", zx_props("className", "explorer-emblems"), zx_list(badges)));
  }
  Value style = zx_join("width:", zx_text(width), "px;height:", zx_text(height), "px;");
  Value props = zx_props("id", cell_id(zx("file-art-"), pane, index), "className",
                         zx_truth(badges) ? "explorer-art marked" : "explorer-art",
                         "style", style, "aria-hidden", "true");
  return zx_element("span", props, children);
}

Value file_label(int pane, int index, Value text, Value style) {
  Value props = zx_props("id", cell_id(zx("file-label-"), pane, index), "className",
                         "explorer-name", "style", style);
  return zx_element("span", props, zx_list(text));
}

static double field(Value box, const char *name) {
  return zx_truth(box) ? zx_number(zx_get(box, name)) : 0;
}

int file_band_hit(int pane, int index, double x, double y, double width, double height,
             Value drag) {
  Value art = zxv_bounds(cell_id(zx("file-art-"), pane, index));
  Value label = zxv_bounds(cell_id(zx("file-label-"), pane, index));
  if (zx_truth(drag)) {
    /* Save renderer allocations relative to the content origin for the lifetime
     * of this gesture. Virtual rows are unmounted as the viewport scrolls. */
    Value cells = zx_get(drag, "cells");
    if (zx_truth(art) && zx_truth(label)) {
      zx_set(cells, index, zx_list(art, label, field(drag, "x"), field(drag, "y")));
    } else {
      Value saved = zx_get(cells, index);
      if (!zx_truth(saved)) return 0;
      art = zx_get(saved, 0);
      label = zx_get(saved, 1);
      x += zx_number(zx_get(saved, 2)) - field(drag, "x");
      y += zx_number(zx_get(saved, 3)) - field(drag, "y");
    }
  } else if (width == 1 && height == 1) {
    /* The event dispatcher already picked a row. Query its two renderer
     * allocations in window coordinates, so padding remains background. */
    if (!zx_truth(art) || !zx_truth(label)) {
      return 0;
    }
    Value view = zx_call(zx_import("ziran/gtk3/view.c", "gtk_icon_view_new"));
    zx_call(zx_import("ziran/gtk3/view.c", "gtk3_append_row"), view,
            zx_list(art, label));
    return zx_truth(zx_call(
        zx_import("ziran/gtk3/view.c", "gtk_icon_view_get_item_at_pos"), view, x, y));
  }
  Value intersects = zx_import("ziran/gtk3/view.c", "gtk3_cell_intersects");
  return zx_truth(zx_call(intersects, x, y, width, height, field(art, "x"),
                          field(art, "y"), field(art, "width"), field(art, "height"),
                          field(label, "x"), field(label, "y"), field(label, "width"),
                          field(label, "height")));
}

int file_hit(int pane, int index, double x, double y, double width, double height) {
  return file_band_hit(pane, index, x, y, width, height, zxv_undefined());
}

/* Compact view fills columns, icon view fills rows. Preserve the original
 * column across pages, including an incomplete last row. */
int file_target(Value key, int index, int count, int columns, int page, int rows) {
  if (zx_equal(key, "End")) {
    return count - 1;
  }
  if (zx_equal(key, "Home") || index < 0) {
    return 0;
  }
  if (rows > 0) {
    int first = index - index % rows;
    int last = first + rows < count ? first + rows - 1 : count - 1;
    if (zx_equal(key, "ArrowUp")) {
      return index > 0 ? index - 1 : 0;
    }
    if (zx_equal(key, "ArrowDown")) {
      return index + 1 < count ? index + 1 : count - 1;
    }
    if (zx_equal(key, "ArrowLeft") && index >= rows) {
      return index - rows;
    }
    if (zx_equal(key, "ArrowRight") && index + rows < count) {
      return index + rows;
    }
    if (zx_equal(key, "PageUp") && index > first + 1) {
      return first;
    }
    if (zx_equal(key, "PageDown") && index < last - 1) {
      return last;
    }
    return index;
  }
  if (zx_equal(key, "ArrowLeft")) {
    return index > 0 ? index - 1 : 0;
  }
  if (zx_equal(key, "ArrowRight")) {
    return index + 1 < count ? index + 1 : count - 1;
  }
  int distance = columns;
  if (zx_equal(key, "PageUp") || zx_equal(key, "PageDown")) {
    distance *= page;
  }
  int first = index % columns;
  int last = index + (count - 1 - index) / columns * columns;
  if (zx_equal(key, "ArrowUp") || zx_equal(key, "PageUp")) {
    return index - distance > first ? index - distance : first;
  }
  if (zx_equal(key, "ArrowDown") || zx_equal(key, "PageDown")) {
    return index + distance < last ? index + distance : last;
  }
  return index;
}

/* A column has a fixed allocation at each zoom level. Leftover width is
 * background, including in a single column pane. */
int file_column_width(int available, int size, Value beside) {
  int width = size + (zx_truth(beside) ? 160 : 80);
  if (width < 104) {
    width = 104;
  }
  return available > 0 && available < width ? available : width;
}

/* Compact mode fills each column from top to bottom. Keep the focused column
 * mounted outside the viewport so keyboard navigation can scroll it into view. */
static void append_column(Value columns, Value render, int col, int rows,
                          int count, double width) {
  Value cells = zx_array();
  int start = col * rows;
  for (int i = start; i < count && i < start + rows; ++i)
    zx_set(cells, i - start, zx_call(render, i));
  Value style = zx_join("position:absolute;top:0;left:", zx_text(col * width),
                        "px;width:", zx_text(width), "px;");
  Value props = zx_props("key", zx_join("column-", zx_text(col)), "style", style);
  zx_set(columns, zx_length(columns), zx_element("div", props, cells));
}

Value compact_list(Value props, Value layout, double height) {
  int rows = field(layout, "rows"), count = field(props, "count");
  int first = field(layout, "first"), end = field(layout, "end");
  int index = field(props, "focused");
  int focus = index < 0 ? -1 : index / rows;
  int total = (count + rows - 1) / rows;
  double width = field(layout, "width");
  Value columns = zx_array(), render = zx_get(props, "render");
  if (focus >= 0 && focus < first - 1 && focus < total)
    append_column(columns, render, focus, rows, count, width);
  for (int col = first > 0 ? first - 1 : 0; col < total && col <= end; ++col)
    append_column(columns, render, col, rows, count, width);
  if (focus > end && focus < total)
    append_column(columns, render, focus, rows, count, width);
  Value style = zx_join("position:relative;flex-shrink:0;width:",
                        zx_text(total * width), "px;height:",
                        zx_text((rows < count ? rows : count) * height), "px;");
  return zx_element("div", zx_props("id", zx_get(props, "id"), "style", style),
                    columns);
}
