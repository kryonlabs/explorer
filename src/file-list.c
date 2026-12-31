#include "file-row.h"
#include "state-access.h"
#include <math.h>
#ifndef get
#define get(module, name) zx_import(module, name)
#define bounds(id) zxv_bounds(id)
#endif
#define store(name) get("./store-core.c", name)
#define nav(name) get("./navigation.c", name)
#define read(s) zx_get(s, "value")
#define pref(name)                                                             \
  read(zx_call(get("./preferences-state.c", "preferenceValue"), name))
#define state(name) read(storeField(name))
#define num(o, k) zx_number(zx_get(o, k))
#define has(o, k) zx_truth(zx_get(o, k))
#define same(a, b, k) zxv_equal(zx_get(a, k), zx_get(b, k))
#define mode(t, m) zx_equal(zx_get(t, "viewMode"), m)
#define current() zx_call(store("currentTab"))
#define paneTab(p) zx_call(nav("paneTab"), p)
#define activePane() zx_number(read(navField("activePane")))
#define drag(name) get("./drag.c", name)
#define columnsFn(name) get("./columns.c", name)
#define view(name) get("./file-view.c", name)
#define layout(name) get("./list-layout.c", name)
#define rubber(name) get("./rubber-band.c", name)
#define ctrl(e) has(e, "ctrlKey")
#define shift(e) has(e, "shiftKey")
#define plain(e) (!ctrl(e) && !shift(e) && !has(e, "altKey"))

static Value widths, compact, outline, band, hover;
Value compactSignal(void) {
  if (!zx_truth(compact)) {
    Value initial = zx_props("rows", 1, "width", 180, "first", 0, "end", 1);
    compact = zx_signal(zx_list(initial, initial));
    widths = zx_signal(zx_list(0, 0));
  }
  return compact;
}
Value outlineSignal(void) {
  if (!zx_truth(outline))
    outline = zx_signal(zx_props("pane", -1, "style", ""));
  return outline;
}
static Value compactAt(int p) { return zx_get(read(compactSignal()), p); }
static void updatePane(Value signal, int p, Value value) {
  Value next = zx_method(read(signal), "slice", 0);
  zx_set(next, p, value);
  zx_set(signal, "value", next);
}
double paneWidth(int p) {
  compactSignal();
  return num(read(widths), p);
}
static Value metrics(int p) {
  Value t = paneTab(p);
  return zx_call(layout("listMetrics"), zx_get(t, "viewMode"), paneWidth(p),
                 zx_call(store("iconSize"), t), pref("beside"));
}
Value gridRow(int p, Value cells) {
  Value attrs = zx_props("className", "explorer-grid-row");
  int inset = num(metrics(p), "inset");
  if (inset)
    zx_set(attrs, "style", zx_join("padding-left:", zx_text(inset), "px;"));
  return zx_element("div", attrs, cells);
}
int fileColumns(int p) { return num(metrics(p), "columns"); }
double iconColumnWidth(int p) { return num(metrics(p), "width"); }
int rowHeight(int p) { return num(metrics(p), "height"); }
int mountedHeight(int p) { return num(metrics(p), "mounted"); }
int displayedIcon(int p) { return num(metrics(p), "icon"); }
static Value areaId(int p, int server) {
  return zx_join(server ? "explorer-server-columns-" : "explorer-files-",
                 zx_text(p));
}
static Value listId(int p, int remote) {
  return zx_join(remote ? "explorer-network-" : "explorer-list-", zx_text(p));
}
void revealFocus(void) {
  zxv_focus(rowId(activePane(), num(current(), "focus")));
}
static int measureCompact(int p, Value area) {
  Value server = bounds(areaId(p, 1));
  if (zx_truth(server))
    area = server;
  if (!has(area, "width") || !has(area, "height"))
    return 0;
  Value list = bounds(listId(p, zx_truth(server))), old = compactAt(p);
  Value next = zx_call(layout("compactMetrics"), area, list,
                       pref("compactChars"), metrics(p));
  if (same(old, next, "rows") && same(old, next, "width") &&
      same(old, next, "first") && same(old, next, "end"))
    return 0;
  updatePane(compact, p, next);
  return 1;
}
static int scroll(Value id, double target, int horizontal) {
  return target >= 0 &&
         zx_truth(zx_call(get("ziran/scroll/client.c", "scroll_to"), id,
                          horizontal ? zx(target) : zx_null(),
                          horizontal ? zx_null() : zx(target)));
}
Value compactWheel(int p, Value remote, Value event) {
  if (!mode(paneTab(p), "compact"))
    return zx_bool(0);
  Value id = areaId(p, zx_truth(remote)), area = bounds(id),
        list = bounds(listId(p, zx_truth(remote)));
  return zx_bool(zx_truth(area) && zx_truth(list) &&
                 scroll(id,
                        zx_number(zx_call(layout("compactWheelTarget"), area,
                                          list, event)),
                        1));
}
int fileTarget(int p, Value key, int index, int count, int columns, int height,
               Value horizontal) {
  Value box = bounds(areaId(p, 0));
  int page = zx_truth(box) ? fmax(1, floor(num(box, "height") / height)) : 1;
  return zx_number(
      zx_call(view("file_target"), key, index, count, columns, page,
              zx_truth(horizontal) ? num(compactAt(p), "rows") : 0));
}
Value CompactList(Value props) {
  int p = num(props, "pane");
  return zx_call(view("compact_list"), props, compactAt(p), rowHeight(p));
}

// Keep the press-time tab immutable. A refresh may replace its entries while
// the drag is active, so only the last validated array is cached separately.
static int fileHit(int p, int i, Value e) {
  return zx_truth(zx_call(view("file_hit"), p, i, zx_get(e, "clientX"),
                          zx_get(e, "clientY"), 1, 1));
}
static int serverBand(Value model) {
  return zx_truth(model) && !has(model, "localLayout");
}
Value startBand(int p, int index, Value e, Value mounted) {
  if (num(e, "button") != 0 || zx_equal(zx_get(e, "pointerType"), "touch"))
    return zx_bool(0);
  Value list = bounds(listId(p, serverBand(mounted))), tab = current(),
        entries = zx_get(tab, "entries");
  if (!zx_truth(list) ||
      !zx_length(zx_truth(mounted) ? zx_get(mounted, "initial") : entries) ||
      (index >= 0 && fileHit(p, index, e)))
    return zx_bool(0);
  zx_call(get("./interaction-state.c", "clearClick"));
  Value start = zx_props("x", num(e, "clientX") - num(list, "x"), "y",
                         num(e, "clientY") - num(list, "y"));
  band = zx_props("mounted", mounted, "pane", p, "tab", tab, "entries", entries,
                  "dragging", zx_bool(0), "nextScroll", 0, "cells", zx_array(),
                  "start", start);
  return zx_bool(1);
}
static int validBand(Value b) {
  Value t = current(), before = zx_get(b, "tab"),
        mounted = zx_get(b, "mounted");
  if (activePane() != num(b, "pane") || !same(t, before, "id") ||
      !same(t, before, "cwd") || !same(t, before, "viewMode") ||
      !same(t, before, "zoom"))
    return 0;
  if (zx_truth(mounted))
    return zx_truth(zx_call(zx_get(mounted, "valid")));
  if (same(t, b, "entries"))
    return 1;
  Value entries = zx_get(t, "entries");
  if (!zx_truth(
          zx_call(rubber("bandRowsMatch"), zx_get(b, "entries"), entries)))
    return 0;
  zx_set(b, "entries", entries);
  return 1;
}
static void applyBand(Value selected, int focus, int anchor) {
  Value tabs = zx_method(state("tabs"), "slice", 0), active = state("active"),
        t = current(), keys = zxv_keys(t), next = zx_object();
  for (int i = 0; i < zx_length(keys); i++) {
    Value key = zx_get(keys, i);
    zx_set(next, key, zx_get(t, key));
  }
  zx_set(next, "selected", selected);
  zx_set(next, "focus", focus);
  zx_set(next, "anchor", anchor);
  zx_set(tabs, active, next);
  zx_set(storeField("tabs"), "value", tabs);
  zx_call(store("selectTab"), active);
}
Value finishBand(Value cancel) {
  Value b = band;
  if (!zx_truth(b))
    return zx_bool(0);
  band = zx_null();
  zx_set(outlineSignal(), "value", zx_props("pane", -1, "style", ""));
  if (zx_truth(cancel) && validBand(b)) {
    Value mounted = zx_get(b, "mounted"), t = zx_get(b, "tab");
    if (zx_truth(mounted))
      zx_call(zx_get(mounted, "restore"));
    else
      applyBand(zx_get(t, "selected"), num(t, "focus"), num(t, "anchor"));
  }
  return zx_get(b, "dragging");
}
static Value bandHit(Value allocation, double i, double x, double y, double w,
                     double h) {
  return zx_call(view("file_band_hit"), zx_get(allocation, "pane"), i,
                 num(allocation, "x") + x, num(allocation, "y") + y, w, h,
                 allocation);
}
static Value bandArea(Value b) {
  return areaId(num(b, "pane"), serverBand(zx_get(b, "mounted")) &&
                                    mode(zx_get(b, "tab"), "compact"));
}
Value moveBand(Value e) {
  Value b = band;
  if (!zx_truth(b))
    return zx_bool(0);
  int p = num(b, "pane"), remote = has(b, "mounted");
  Value area = bounds(bandArea(b)),
        list = bounds(listId(p, serverBand(zx_get(b, "mounted"))));
  if (!validBand(b) || !zx_truth(area) || !zx_truth(list)) {
    finishBand(zx_bool(0));
    zx_call(drag("endDrag"));
    return zx_bool(1);
  }
  Value start = zx_get(b, "start"),
        end = zx_call(rubber("bandEndpoint"), area, list, e, start,
                      zx_get(b, "dragging"));
  if (!zx_truth(end))
    return zx_bool(0);
  zx_call(get("./interaction-state.c", "clearClick"));
  zx_set(b, "dragging", zx_bool(1));
  zx_set(b, "pointer", e);
  zx_call(drag("endDrag"));
  Value t = zx_get(b, "tab"), mounted = zx_get(b, "mounted"), m = metrics(p),
        c = compactAt(p);
  Value allocation = zx_props("pane", p, "cells", zx_get(b, "cells"), "x",
                              zx_get(list, "x"), "y", zx_get(list, "y"));
  Value grid = zx_props(
      "width",
      num(mode(t, "compact") ? c
          : mode(t, "icons") ? m
                             : list,
          "width"),
      "rows", mode(t, "compact") ? num(c, "rows") : 0, "height",
      num(m, serverBand(mounted) && mode(t, "list") ? "mounted" : "height"),
      "columns", zx_get(m, "columns"), "inset", zx_get(m, "inset"), "hit",
      zx_bind(bandHit, allocation));
  Value result =
      zx_call(rubber("bandSelection"), grid, start, end,
              remote ? zx_get(mounted, "initial") : zx_get(t, "selected"),
              zx_bool(ctrl(e)), zx_bool(shift(e)));
  int focus = num(result, "focus");
  Value selected = zx_get(result, "selected");
  if (remote)
    zx_call(zx_get(mounted, "apply"), selected, focus, zx_bool(shift(e)));
  else
    applyBand(selected, focus < 0 ? num(t, "focus") : focus,
              shift(e) ? num(t, "anchor") : focus);
  Value style = zx_join("left:", zx_text(zx_get(result, "left")),
                        "px;top:", zx_text(zx_get(result, "top")),
                        "px;width:", zx_text(zx_get(result, "width")),
                        "px;height:", zx_text(zx_get(result, "height")), "px;");
  zx_set(outlineSignal(), "value", zx_props("pane", p, "style", style));
  return zx_bool(1);
}
static int scrollBand(int p) {
  Value b = band;
  if (!zx_truth(b) || num(b, "pane") != p || !has(b, "dragging"))
    return 0;
  double time = zxv_now();
  if (time < num(b, "nextScroll"))
    return 0;
  Value id = bandArea(b), area = bounds(id),
        list = bounds(listId(p, serverBand(zx_get(b, "mounted")))),
        e = zx_get(b, "pointer");
  if (!zx_truth(area) || !zx_truth(list) || !validBand(b))
    return zx_truth(finishBand(zx_bool(0)));
  int horizontal = mode(zx_get(b, "tab"), "compact");
  int target = zx_number(
      zx_call(rubber("bandScrollTarget"), area, list, e, zx_bool(horizontal)));
  if (target < 0)
    return 0;
  zx_set(b, "nextScroll", time + 30);
  moveBand(e);
  return scroll(id, target, horizontal);
}
static Value cancelPointer(Value e) {
  zx_call(drag("endDrag"));
  finishBand(zx_bool(1));
  return zx_bool(1);
}
static void openEntry(int index) {
  Value cwd = zx_get(current(), "cwd");
  zx_call(store("activate"), index);
  if (!zxv_equal(cwd, zx_get(current(), "cwd")))
    zx_call(nav("focusFiles"));
}
Value scheduleHover(int p, int row, Value e, Value select) {
  if (zx_truth(pref("singleClick")) && zx_truth(pref("hoverDelay")) &&
      p == activePane() && plain(e) &&
      !zx_equal(zx_get(e, "pointerType"), "touch"))
    hover = zx_props("tab", paneTab(p), "row", row, "due",
                     zxv_now() + zx_number(pref("hoverDelay")), "select", select);
  return zx_bool(0);
}
Value cancelHover(int row) {
  if (row < 0 || (zx_truth(hover) && num(hover, "row") == row))
    hover = zx_null();
  return zx_bool(0);
}
static int selectHovered(int p) {
  if (!zx_truth(hover) || p != activePane() || zxv_now() < num(hover, "due"))
    return 0;
  Value pending = hover, t = zx_get(pending, "tab");
  hover = zx_null();
  if (!zxv_equal(t, current()) || !zx_truth(pref("singleClick")) ||
      !zx_truth(pref("hoverDelay")) || zx_truth(pref("preferencesOpen")) ||
      zx_truth(state("busy")) || zx_truth(state("editingLocation")) ||
      zx_truth(state("menuIndex")) || zx_truth(state("context")) ||
      has(state("dialog"), "kind") || zx_truth(band))
    return 0;
  if (has(pending, "select"))
    return zx_truth(zx_call(zx_get(pending, "select")));
  int i = num(pending, "row");
  if (has(zx_get(t, "selected"), i))
    return 0;
  zx_call(store("clickRow"), i, zx_bool(0), zx_bool(0));
  return 1;
}
static Value matchRow(double i) {
  if (i < 0)
    zx_call(store("clearSelection"));
  else {
    zx_call(store("clickRow"), i, zx_bool(0), zx_bool(0));
    revealFocus();
  }
  return zx_bool(1);
}
static int treeKey(Value t, Value entry, int i, Value key) {
  if (!zx_truth(entry))
    return 0;
  Value entries = zx_get(t, "entries");
  int depth = has(entry, "depth") ? num(entry, "depth") : 0;
  if (zx_equal(key, "ArrowRight") &&
      zx_truth(zx_call(store("canExpand"), t, entry))) {
    if (!has(entry, "expanded"))
      zx_call(store("toggleExpanded"), i);
    else if (i + 1 < zx_length(entries) &&
             num(zx_get(entries, i + 1), "depth") > depth) {
      zx_call(store("moveFocus"), 1, zx_bool(0), zx_bool(0));
      revealFocus();
    }
    return 1;
  }
  if (!zx_equal(key, "ArrowLeft"))
    return 0;
  if (has(entry, "expanded")) {
    zx_call(store("toggleExpanded"), i);
    return 1;
  }
  if (!depth)
    return 0;
  int parent = i - 1;
  while (parent > 0 && num(zx_get(entries, parent), "depth") >= depth)
    parent--;
  zx_call(store("moveFocus"), parent - i, zx_bool(0), zx_bool(0));
  revealFocus();
  return 1;
}
static Value listKey(Value pane, Value e) {
  cancelHover(-1);
  Value key = zx_get(e, "key");
  if (zx_equal(key, "Escape") && zx_truth(band))
    return cancelPointer(e);
  zx_call(nav("activatePane"), pane);
  Value t = current();
  if (zx_truth(zx_call(get("./interaction-state.c", "typeaheadKey"), e,
                       zx_get(t, "entries"), zx_get(t, "focus"),
                       zxv_callback(matchRow))))
    return zx_bool(1);
  t = current();
  Value action =
      zx_call(get("./list-input.c", "listKeyAction"), e, zx_get(t, "viewMode"));
  if (zx_equal(action, "pass"))
    return zx_bool(0);
  if (zx_equal(action, "consume"))
    return zx_bool(1);
  int i = num(t, "focus"), p = zx_number(pane);
  Value entries = zx_get(t, "entries"), entry = zx_get(entries, i);
  int selected = has(zx_get(t, "selected"), i);
  if (zx_equal(action, "menu")) {
    Value row = bounds(rowId(p, i));
    if (zx_truth(entry) && !selected)
      zx_call(store("clickRow"), i, zx_bool(0), zx_bool(0));
    zx_call(store("openContextMenu"), zx_truth(row) ? num(row, "x") + 24 : 24,
            zx_truth(row) ? num(row, "y") + num(row, "height") : 24,
            zx_truth(entry) ? i : -1);
  } else if (zx_equal(action, "open")) {
    if (ctrl(e) && zx_truth(entry) && zx_equal(zx_get(entry, "kind"), "dir")) {
      if (selected)
        zx_call(store("openSelectedFolders"), zx_bool(0));
      else
        zx_call(store("openFolderTab"), zx_call(store("entryPath"), t, entry));
      zx_call(nav("focusFiles"));
    } else
      openEntry(i);
  } else if (zx_equal(action, "space")) {
    if (shift(e))
      zx_call(store("clickRow"), i, zx_bool(ctrl(e)), zx_bool(1));
    else
      zx_call(store("spaceToggle"));
  } else if (zx_equal(action, "tree"))
    return zx_bool(treeKey(t, entry, i, key));
  else {
    int target = fileTarget(p, key, i, zx_length(entries), fileColumns(p),
                            rowHeight(p), zx_bool(mode(t, "compact")));
    zx_call(store("moveFocus"), target - i, zx_bool(shift(e)),
            zx_bool(ctrl(e)));
    revealFocus();
  }
  return zx_bool(1);
}
static Value press(Value pos, Value e) {
  int p = num(pos, "pane"), i = num(pos, "index");
  cancelHover(-1);
  zx_call(get("./interaction-state.c", "clearPrefix"));
  zx_call(nav("activatePane"), p);
  int capture = zx_truth(startBand(p, i, e, zx_null()));
  if (i >= 0 && !capture)
    zx_call(drag("beginDrag"), p, i, e);
  else if (num(e, "button") == 0 && !ctrl(e) && !shift(e))
    zx_call(store("clearSelection"));
  return zx_bool(i >= 0 || capture);
}
static Value motion(Value e) {
  return zx_truth(band) ? moveBand(e) : zx_call(drag("moveDrag"), e);
}
static Value release(Value pos, Value e) {
  int p = num(pos, "pane"), i = num(pos, "index"), button = num(e, "button");
  if (i < 0 || zx_truth(band)) {
    moveBand(e);
    finishBand(zx_bool(0));
    return zx_bool(1);
  }
  int clicked = zx_truth(zx_call(drag("endDrag")));
  if (button != 1 && (!clicked || button != 0))
    return zx_bool(0);
  Value box = bounds(rowId(p, i));
  double x = num(e, "clientX"), y = num(e, "clientY");
  if (!zx_truth(box) || x < num(box, "x") ||
      x >= num(box, "x") + num(box, "width") || y < num(box, "y") ||
      y >= num(box, "y") + num(box, "height"))
    return zx_bool(0);
  zx_call(nav("activatePane"), p);
  Value t = current(), entry = zx_get(zx_get(t, "entries"), i);
  if (!zx_truth(entry))
    return zx_bool(0);
  Value path = zx_call(store("entryPath"), t, entry);
  if (button == 1) {
    if (zx_equal(zx_get(entry, "kind"), "dir")) {
      zx_call(nav("middleOpen"), path);
      zx_call(nav("focusFiles"));
    }
    return zx_bool(1);
  }
  if (zx_truth(zx_call(get("./interaction-state.c", "clickRepeated"),
                       zx_get(t, "id"), p, path, e))) {
    if (!zx_truth(pref("singleClick")))
      openEntry(i);
    return zx_bool(1);
  }
  zx_call(store("clickRow"), i, zx_bool(ctrl(e)), zx_bool(shift(e)));
  revealFocus();
  if (plain(e) && zx_truth(pref("singleClick")))
    openEntry(i);
  return zx_bool(1);
}
static Value clickEntry(Value pos, Value e) {
  if (num(e, "detail") == 0) {
    zx_call(nav("activatePane"), zx_get(pos, "pane"));
    zx_call(store("clickRow"), zx_get(pos, "index"), zx_bool(ctrl(e)),
            zx_bool(shift(e)));
    revealFocus();
  }
  return zx_bool(1);
}
static Value menu(Value pos, Value e) {
  int p = num(pos, "pane"), i = num(pos, "index");
  zx_call(nav("activatePane"), p);
  if (i >= 0) {
    if (!fileHit(p, i, e)) {
      zx_call(store("clearSelection"));
      i = -1;
    } else if (!has(zx_get(current(), "selected"), i))
      zx_call(store("clickRow"), i, zx_bool(0), zx_bool(0));
  }
  zx_call(store("openContextMenu"), zx_get(e, "clientX"), zx_get(e, "clientY"),
          i);
  return zx_bool(1);
}
static Value enter(Value pos, Value e) {
  return scheduleHover(num(pos, "pane"), num(pos, "index"), e, zx_null());
}
static Value leave(Value pos, Value e) {
  return cancelHover(num(pos, "index"));
}
static Value wheel(Value p, Value e) {
  return compactWheel(zx_number(p), zx_bool(0), e);
}
static Value handlers(int p, int i) {
  Value pos = zx_props("pane", p, "index", i);
  Value attrs = zx_props("onPointerDown", zx_bind(press, pos), "onPointerUp",
                         zx_bind(release, pos), "onPointerCancel",
                         zxv_callback(cancelPointer), "onContextMenu",
                         zx_bind(menu, pos));
  if (i < 0) {
    zx_set(attrs, "onPointerMove", zxv_callback(moveBand));
    zx_set(attrs, "onWheel", zx_bind(wheel, p));
    zx_set(attrs, "onKeyDown", zx_bind(listKey, p));
  } else {
    zx_set(attrs, "onPointerMove", zxv_callback(motion));
    zx_set(attrs, "onClick", zx_bind(clickEntry, pos));
    zx_set(attrs, "onPointerEnter", zx_bind(enter, pos));
    zx_set(attrs, "onPointerLeave", zx_bind(leave, pos));
  }
  return attrs;
}
#define counts(name) get("./folder-counts.c", name)
static int countColumn(int p, double width) {
  Value fields = zx_call(get("./column-state.c", "visibleColumns"), p, width);
  for (int i = 0; i < zx_length(fields); i++)
    if (num(zx_get(fields, i), "id") == 1)
      return 1;
  return 0;
}
// Measure before the artwork queue runs. Compact pages are column-major.
Value tickFileList(int p) {
  Value area = bounds(areaId(p, 0));
  if (!zx_truth(area)) {
    zx_call(counts("clearCounts"), p);
    return zx_bool(0);
  }
  int changed = scrollBand(p) || selectHovered(p);
  if (paneWidth(p) != num(area, "width")) {
    updatePane(widths, p, zx_get(area, "width"));
    changed = 1;
  }
  Value t = paneTab(p), entries = zx_get(t, "entries");
  int count = zx_length(entries), horizontal = mode(t, "compact"),
      details = mode(t, "list");
  if (horizontal && measureCompact(p, area))
    changed = 1;
  if (!count || num(area, "height") <= 0) {
    zx_call(counts("clearCounts"), p);
    if (!count && details && zx_truth(read(zx_call(get("./column-state.c", "columnState"))))) {
      Value remote = bounds(listId(p, 1));
      if (zx_truth(remote)) {
        int height = mountedHeight(p),
            first =
                fmax(0, floor((num(area, "y") - num(remote, "y")) / height));
        changed |=
            zx_truth(zx_call(columnsFn("fitColumns"), p, t, first,
                             first + ceil(num(area, "height") / height) + 1,
                             zx_call(store("iconSize"), t)));
      }
    }
    return zx_bool(changed);
  }
  Value list = bounds(listId(p, 0)), m = metrics(p), c = compactAt(p);
  double offset = zx_truth(list) ? fmax(0, num(area, "y") - num(list, "y")) : 0;
  int height = num(m, "height"), columns = num(m, "columns");
  int first = horizontal ? num(c, "first") * num(c, "rows")
                         : floor(offset / height) * columns;
  int end = fmin(count,
                 horizontal
                     ? num(c, "end") * num(c, "rows")
                     : ceil((offset + num(area, "height")) / height) * columns);
  Value size = zx_call(store("iconSize"), t);
  for (int i = first; i < end; i++) {
    Value entry = zx_get(entries, i);
    zx_call(get("./artwork.c", "requestArtwork"),
            artworkPath(entry, zx_call(store("entryPath"), t, entry)),
            artworkRevision(entry), size,
            zx_call(get("./model.c", "showThumbnail"), entry));
  }
  Value local = pref("folderCounts"), remote = pref("serverFolderCounts");
  if ((zx_truth(local) || zx_truth(remote)) && details &&
      countColumn(p, num(area, "width")))
    changed |= zx_truth(
        zx_call(counts("tickCounts"), p, t, first, end, local, remote));
  else
    zx_call(counts("clearCounts"), p);
  return zx_bool(
      zx_truth(zx_call(columnsFn("fitColumns"), p, t, first, end, size)) ||
      changed);
}
Value compactName(Value name) {
  int end = zx_number(zx_call(get("./rename.c", "offset"), name, 0,
                              pref("compactChars"), zx_bool(0)));
  return end < zx_length(name) ? zx_join(zx_method(name, "slice", 0, end), "…")
                               : name;
}
Value detailColumns(int p, Value mounted) {
  return zx_call(get("./detail-header.c", "detailFields"), p, paneWidth(p),
                 mounted);
}
Value detailHeader(int p, Value mounted) {
  return zx_call(
      get("./detail-header.c", "DetailHeader"),
      zx_props("pane", p, "width", paneWidth(p), "mounted", mounted));
}
static Value cell(Value pane, double i) {
  int p = zx_number(pane);
  return zx_call(get("./file-row.c", "fileRow"),
                 zx_props("pane", p, "index", i), paneWidth(p), handlers(p, i),
                 metrics(p), zxv_callback(compactName));
}
static Value rowCount(Value ctx) {
  Value entries = zx_get(paneTab(num(ctx, "pane")), "entries");
  return zx(ceil(zx_length(entries) / num(ctx, "columns")));
}
static Value retain(Value ctx) {
  return zx_list(
      floor(num(paneTab(num(ctx, "pane")), "focus") / num(ctx, "columns")));
}
static Value rowKey(Value ctx, double row) {
  Value t = paneTab(num(ctx, "pane")),
        entry = zx_get(zx_get(t, "entries"), row * num(ctx, "columns"));
  if (!zx_truth(entry))
    return zx("empty");
  return entryKey(entry, zx_call(store("entryPath"), t, entry));
}
static Value renderRow(Value ctx, double row) {
  Value pane = zx_get(ctx, "pane"), entries = zx_get(paneTab(pane), "entries"),
        cells = zx_array();
  int columns = num(ctx, "columns");
  for (int i = row * columns; i < zx_length(entries) && i < (row + 1) * columns;
       i++)
    zx_method(cells, "push", cell(pane, i));
  return gridRow(num(ctx, "pane"), cells);
}
static Value listing(int p, Value t) {
  Value id = listId(p, 0);
  if (mode(t, "compact"))
    return CompactList(
        zx_props("pane", p, "id", id, "count", zx_length(zx_get(t, "entries")),
                 "focused", zx_get(t, "focus"), "render", zx_bind(cell, p)));
  Value ctx = zx_props("pane", p, "columns", fileColumns(p));
  return zx_call(get("ziran/ui/content.c", "ui_virtual_list"),
                 zx_props("id", id, "count", zx_bind(rowCount, ctx),
                          "rowHeight", rowHeight(p), "retain",
                          zx_bind(retain, ctx), "rowKey", zx_bind(rowKey, ctx),
                          "render", zx_bind(renderRow, ctx)));
}
Value FileList(Value props) {
  int p = num(props, "pane");
  Value t = paneTab(p), cwd = zx_get(t, "cwd"),
        directory = zx_get(t, "directory"), attrs = handlers(p, -1);
  int busy = zx_truth(directory) && has(directory, "loading");
  zx_set(attrs, "id", areaId(p, 0));
  zx_set(attrs, "key", zx_join(zx_text(zx_get(t, "id")), ":", cwd));
  zx_set(attrs, "className", "explorer-rows");
  zx_set(attrs, "role", "listbox");
  zx_set(attrs, "aria-label", zx_join("Files in ", cwd));
  zx_set(attrs, "aria-multiselectable", "true");
  zx_set(attrs, "aria-busy", zx_bool(busy));
  zx_set(attrs, "tabIndex", 0);
  Value empty = zx_element(
      "p",
      zx_props("className", "explorer-empty", "when",
               zx_bool(!zx_length(zx_get(t, "entries")) && !busy)),
      zx_list(has(t, "searching") ? "No matching files" : "No items"));
  Value line = read(outlineSignal());
  Value border =
      zx_element("div",
                 zx_props("className", "explorer-rubber-band", "aria-hidden",
                          "true", "when", zx_bool(num(line, "pane") == p),
                          "style", zx_get(line, "style")),
                 zx_array());
  Value rows = zx_element("div", attrs, zx_list(empty, listing(p, t), border));
  return zx_element("div", zx_props("className", "explorer-fileview"),
                    zx_list(zx_call(columnsFn("ColumnEditor"), props),
                            detailHeader(p, zx_bool(0)), rows));
}
