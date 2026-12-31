#include "view-controls.h"
#define columns(name) zx_import("./columns.c", name)

/* Server rows reserve space for actions and have no trash or link-count
 * metadata. Normalize only the surviving widths, preserving user order. */
Value detailFields(int pane, double width, Value remote) {
  int mounted = zx_truth(remote);
  Value fields =
      zx_call(zx_import("./column-state.c", "visibleColumns"), pane, mounted ? width - 138 : width);
  if (!mounted)
    return fields;
  Value result = zx_array();
  double total = 0;
  for (int i = 0; i < zx_length(fields); ++i) {
    Value column = zx_get(fields, i);
    int id = number(column, "id");
    if (id == 8 || id == 13 || id == 14)
      continue;
    total += number(column, "width");
    push(result, column);
  }
  for (int i = 0; i < zx_length(result); ++i) {
    Value column = zx_get(result, i);
    zx_set(column, "width", number(column, "width") * 100 / total);
  }
  return result;
}

static Value sortMode(int id) {
  return zx_get(zx_list("name", "size", "type", "modified", "extension",
                        "permissions", "size", "location", "original", "owner",
                        "group", "accessed", "changed", "links", "deleted",
                        "created"),
                id);
}

static void sortColumn(Value column, Value pane) {
  int id = zx_number(
      zx_call(gtk("gtk_tree_view_column_get_sort_column_id"), column));
  zx_call(nav("activatePane"), pane);
  zx_call(store("setSortMode"), sortMode(id));
}

static void clickColumn(Value column) {
  zx_call(gtk("gtk_tree_view_column_clicked"), column);
}

static Value configure(double pane) {
  zx_call(nav("activatePane"), pane);
  zx_call(zx_import("./column-state.c", "configureColumns"));
  return zx_bool(1);
}

static Value heading(Value column) {
  Value label = zx_call(gtk("gtk_tree_view_column_get_title"), column);
  int sorted =
      zx_truth(zx_call(gtk("gtk_tree_view_column_get_sort_indicator"), column));
  int reverse =
      zx_number(zx_call(gtk("gtk_tree_view_column_get_sort_order"), column));
  Value accessible =
      zx_join("Sort by ", label,
              sorted ? (reverse ? ", descending" : ", ascending") : "");
  Value props = zx_props("className", "explorer-header-cell", "aria-pressed",
                         zx_bool(sorted), "aria-label", accessible, "title",
                         zx_join(label, " · Right-click to configure columns"),
                         "onClick", zx_bind(clickColumn, column));
  return zx_element("button", props,
                    zx_list(label, sorted ? (reverse ? " ↓" : " ↑") : ""));
}

Value DetailHeader(Value props) {
  int pane = number(props, "pane"), mounted = field(props, "mounted");
  Value tab = zx_call(nav("paneTab"), pane);
  int details = eq(zx_get(tab, "viewMode"), "list");
  Value headers = zx_array();
  Value fields =
      details ? detailFields(pane, number(props, "width"), zx_bool(mounted))
              : zx_array();
  for (int i = 0; i < zx_length(fields); ++i) {
    Value item = zx_get(fields, i);
    int id = number(item, "id");
    Value column = zx_call(gtk("gtk_tree_view_column_new"));
    zx_call(gtk("gtk_tree_view_column_set_title"), column,
            zx_call(columns("columnLabel"), id));
    zx_call(gtk("gtk_tree_view_column_set_sort_column_id"), column, id);
    zx_call(gtk("gtk_tree_view_column_set_sort_indicator"), column,
            zx_bool(zxv_equal(sortMode(id), zx_get(tab, "sortMode"))));
    zx_call(gtk("gtk_tree_view_column_set_sort_order"), column,
            field(tab, "sortReverse") ? 1 : 0);
    zx_call(
        gtk("gtk_tree_view_column_set_resizable"), column,
        zx_bool(!enabled(zx_call(zx_import("./column-state.c", "columnState"))) && i + 1 < zx_length(fields)));
    zx_call(gtk("g_signal_connect"), column, "clicked",
            zxv_callback(sortColumn), pane);
    Value children = zx_list(heading(column));
    if (zx_truth(zx_call(gtk("gtk_tree_view_column_get_resizable"), column))) {
      Value divider =
          zx_props("pane", pane, "id", id, "rightId",
                   zx_get(zx_get(fields, i + 1), "id"), "percent",
                   zx_get(item, "width"), "inset", mounted ? 130 : 20);
      push(children, zx_call(columns("Divider"), divider));
    }
    Value style = zx_join("width:", zx_text(number(item, "width")), "%;");
    push(headers,
         zx_element("div",
                    zx_props("className", "explorer-heading", "style", style),
                    children));
  }
  return zx_element(
      "div",
      zx_props("className",
               mounted ? "explorer-header server-header" : "explorer-header",
               "when", zx_bool(details), "onContextMenu",
               zx_bind(configure, pane)),
      headers);
}
