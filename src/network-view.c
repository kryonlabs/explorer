#include "menu-ui.h"
#include "state-access.h"
#include <math.h>
#define files(name) zx_import("./file-list.c", name)
#define device(name) zx_import("./devices.c", name)
#define preview(name) zx_import("./server-preview.c", name)
#define enabled(signal) zx_truth(read(signal))
#define has(obj, key) zx_truth(zx_get(obj, key))
#define uri(item) zx_get(item, "uri")
#define paneOf(ctx) zx_get(ctx, "pane")
#define rowsOf(ctx) zx_get(ctx, "rows")
#define itemOf(ctx) zx_get(ctx, "item")
#define tabAt(pane) zx_call(nav("paneTab"), pane)
#define activate(ctx) zx_call(nav("activatePane"), paneOf(ctx))
#define mark network("markLocations")

static Value pressed;
static double pressX, pressY;
static int dragged;
static int busy(void) {
  return enabled(zx_call(network("networkValue"), "networkAction")) || enabled(zx_call(network("networkValue"), "discovery"));
}
static Value listId(Value pane) {
  return zx_join("explorer-network-", zx_text(pane));
}
static Value areaId(Value pane) {
  return zx_join("explorer-files-", zx_text(pane));
}
static Value itemId(Value pane, int index) {
  return zx_join("network-item-", zx_text(pane), "-", zx_text(index));
}
static Value rowsAt(Value pane, Value tab, Value path) {
  return zx_call(network("networkRows"), pane, tab,
                 zx_call(network("networkListing"), path));
}
static int focused(Value tab, Value rows) {
  Value state = zx_get(tab, "remote");
  if (!zx_truth(state))
    return -1;
  Value focus = zx_get(state, "focus");
  for (int i = 0; i < zx_length(rows); i++)
    if (zxv_equal(uri(zx_get(rows, i)), focus))
      return i;
  return -1;
}
static int selected(Value tab, Value item) {
  Value state = zx_get(tab, "remote");
  return zx_truth(state) && has(zx_get(state, "selected"), uri(item));
}
static void matchRow(Value ctx, double index) {
  if (index < 0)
    zx_call(mark, rowsOf(ctx), "none", zxv_undefined(), zx_bool(0), zx_bool(0));
  else {
    zx_call(mark, rowsOf(ctx), "row", index, zx_bool(0), zx_bool(0));
    zxv_focus(itemId(paneOf(ctx), index));
  }
}
static Value navigate(Value ctx, Value event) {
  zx_call(files("cancelHover"), -1);
  Value key = zx_get(event, "key"), pane = paneOf(ctx), rows = rowsOf(ctx);
  if (eq(key, "Escape") && zx_truth(zx_call(files("finishBand"), zx_bool(1))))
    return zx_bool(1);
  if (!zx_length(rows))
    return zx_bool(0);
  activate(ctx);
  Value tab = tabAt(pane), path = zx_get(tab, "cwd");
  int index = focused(tab, rows),
      mounted = has(storeField("mountedParents"), path);
  if (zx_truth(zx_call(zx_import("./interaction-state.c", "typeaheadKey"),
                       event, rows, index, zx_bind(matchRow, ctx))))
    return zx_bool(1);
  Value action = zx_call(zx_import("./list-input.c", "listKeyAction"), event,
                         zx_get(tab, "viewMode"));
  if (eq(action, "pass") || eq(action, "tree"))
    return zx_bool(0);
  if (eq(action, "consume"))
    return zx_bool(1);
  Value item = index < 0 ? zx_null() : zx_get(rows, index);
  if (eq(action, "menu")) {
    if (!mounted)
      return zx_bool(0);
    if (index >= 0 && !selected(tab, item))
      zx_call(mark, rows, "row", index, zx_bool(0), zx_bool(0));
    Value box = zxv_bounds(itemId(pane, index));
    if (!zx_truth(box))
      box = zxv_bounds(areaId(pane));
    zx_call(network("remoteMenu"), pane,
            zx_truth(box) ? number(box, "x") + 24 : 24,
            zx_truth(box) ? number(box, "y") + 24 : 24, index);
    return zx_bool(1);
  }
  int ctrl = has(event, "ctrlKey"), space = eq(key, " ");
  if (eq(action, "open")) {
    int chosen =
        index < 0
            ? zx_length(zx_call(zx_import("./network-rules.c", "selectedLocations"), tab, rows)) > 0
            : selected(tab, item);
    int tabs = ctrl && (index < 0 || has(item, "browse") || has(item, "link"));
    if (chosen && mounted)
      zx_call(network("remoteCommand"), pane, tabs ? "openTab" : "open");
    else if (index < 0)
      return zx_bool(0);
    else if (tabs)
      zx_call(network("openRemoteTab"), item, path);
    else
      zx_call(network("openLocation"), item);
    Value after = tabAt(pane);
    if (!zxv_equal(zx_get(after, "id"), zx_get(tab, "id")) ||
        !zxv_equal(zx_get(after, "cwd"), path))
      zx_call(nav("focusFiles"));
    return zx_bool(1);
  }
  index = zx_number(zx_call(files("fileTarget"), pane, key, index,
                            zx_length(rows), zx_get(ctx, "columns"),
                            zx_get(ctx, "height"), zx_get(ctx, "compact")));
  zx_call(mark, rows, ctrl && !space ? "focus" : "row", index,
          zx_bool(ctrl || space), zx_get(event, "shiftKey"));
  zxv_focus(itemId(pane, index));
  return zx_bool(1);
}
static int countFolders(Value pane, Value mode) {
  if (!enabled(pref("serverFolderCounts")) || !eq(mode, "list"))
    return 0;
  Value fields = zx_call(files("detailColumns"), pane, zx_bool(1));
  for (int i = 0; i < zx_length(fields); i++)
    if (number(zx_get(fields, i), "id") == 1)
      return 1;
  return 0;
}
// Limit background requests across both panes, starting with the active one.
Value visibleServerItems(void) {
  Value visible = zx_array();
  int photos = enabled(modelField("serverThumbnails")) &&
               enabled(modelField("thumbnails"));
  if (!photos && !enabled(pref("serverFolderCounts")))
    return visible;
  int split = enabled(navField("split")),
      active = zx_number(read(navField("activePane")));
  for (int n = 0; n <= split; n++) {
    Value pane = zx(split ? (n ? 1 - active : active) : 0), tab = tabAt(pane),
          path = zx_get(tab, "cwd"), mode = zx_get(tab, "viewMode");
    if (!has(storeField("mountedParents"), path))
      continue;
    int count = countFolders(pane, mode);
    if (!photos && !count)
      continue;
    Value list = zxv_bounds(listId(pane)), area = zxv_bounds(areaId(pane));
    if (!zx_truth(list) || !zx_truth(area))
      continue;
    Value rows = rowsAt(pane, tab, path);
    int first, end;
    if (eq(mode, "compact")) {
      Value layout = zx_get(read(zx_call(files("compactSignal"))), pane);
      first = number(layout, "first") * number(layout, "rows");
      end = number(layout, "end") * number(layout, "rows");
    } else {
      double height =
          zx_number(eq(mode, "list") ? zx_call(files("mountedHeight"), pane)
                                     : zx_call(files("rowHeight"), pane));
      int columns = zx_number(zx_call(files("fileColumns"), pane));
      double offset = number(area, "y") - number(list, "y");
      first = offset > 0 ? floor(offset / height) * columns : 0;
      end = ceil((offset + number(area, "height")) / height) * columns;
    }
    for (int i = first;
         i < end && i < zx_length(rows) && zx_length(visible) < 48; i++) {
      Value item = zx_get(rows, i);
      if (has(item, "link"))
        continue;
      if (has(item, "file")
              ? photos &&
                    zx_truth(zx_call(
                        zx_import("./model.c", "showThumbnail"),
                        zx_call(zx_import("./network-entry.c", "serverEntry"),
                                item)))
              : count)
        push(visible, item);
    }
  }
  return visible;
}
static Value validBand(Value ctx) {
  Value pane = paneOf(ctx);
  return zx_bool(
      zxv_equal(rowsAt(pane, tabAt(pane), zx_get(ctx, "path")), rowsOf(ctx)));
}
static void restoreBand(Value before) {
  zx_call(store("selectRemote"), before);
}
static void applyBand(Value ctx, Value marks, double index, Value shift) {
  Value rows = rowsOf(ctx), before = zx_get(ctx, "before"),
        selection = zx_object();
  for (int i = 0; i < zx_length(marks); i++)
    if (has(marks, i))
      zx_set(selection, uri(zx_get(rows, i)), zx_bool(1));
  Value focus = index < 0 ? zx_get(before, "focus") : uri(zx_get(rows, index));
  zx_call(store("selectRemote"),
          zx_props("selected", selection, "focus", focus, "anchor",
                   zx_truth(shift) ? zx_get(before, "anchor") : focus));
}
// Computer and mounted folders use URI-keyed selection with different layouts.
Value locationBand(Value ctx, Value event, Value valid, Value localLayout) {
  Value pane = paneOf(ctx);
  activate(ctx);
  zx_call(files("cancelHover"), -1);
  zx_call(zx_import("./interaction-state.c", "clearPrefix"));
  Value rows = rowsOf(ctx), tab = tabAt(pane), before = zx_get(tab, "remote"),
        initial = zx_array();
  if (!zx_truth(before))
    before = zx_props("selected", zx_object(), "focus", "", "anchor", "");
  for (int i = 0; i < zx_length(rows); i++)
    push(initial, zx_bool(selected(tab, zx_get(rows, i))));
  Value band =
      zx_props("initial", initial, "valid", valid, "restore",
               zx_bind(restoreBand, before), "apply",
               zx_bind(applyBand, zx_props("before", before, "rows", rows)));
  zx_set(band, "localLayout", localLayout);
  Value captured = zx_call(files("startBand"), pane, -1, event, band);
  if (zx_truth(captured) && !has(event, "ctrlKey") && !has(event, "shiftKey"))
    zx_call(mark, rows, "none", zxv_undefined(), zx_bool(0), zx_bool(0));
  return captured;
}
static Value startBand(Value ctx, Value event) {
  if (!has(ctx, "mounted") || zx_truth(pressed) ||
      number(event, "button") != 0 || eq(zx_get(event, "pointerType"), "touch"))
    return zx_bool(0);
  Value pane = paneOf(ctx), list = zxv_bounds(listId(pane));
  if (!zx_truth(list) || number(event, "clientY") < number(list, "y"))
    return zx_bool(0);
  return locationBand(ctx, event, zx_bind(validBand, ctx), zx_bool(0));
}
static Value cancelBand(void) {
  return zx_call(files("finishBand"), zx_bool(1));
}
static void endBand(Value event) {
  zx_call(files("moveBand"), event);
  zx_call(files("finishBand"), zx_bool(0));
}
static int hit(Value ctx, Value event) {
  return zx_truth(zx_call(zx_import("./file-view.c", "file_hit"), paneOf(ctx),
                          zx_get(ctx, "index"), zx_get(event, "clientX"),
                          zx_get(event, "clientY"), 1, 1));
}
static Value contextMenu(Value ctx, Value event) {
  if (!has(ctx, "mounted"))
    return zx_bool(0);
  activate(ctx);
  int index = -1;
  if (has(ctx, "item")) {
    zx_call(zx_import("./interaction-state.c", "clearClick"));
    if (!hit(ctx, event))
      return zx_bool(0);
    index = number(ctx, "index");
    if (!has(ctx, "marked"))
      zx_call(mark, rowsOf(ctx), "row", index, zx_bool(0), zx_bool(0));
  } else
    zx_call(mark, rowsOf(ctx), "none", zxv_undefined(), zx_bool(0), zx_bool(0));
  zx_call(network("remoteMenu"), paneOf(ctx), zx_get(event, "clientX"),
          zx_get(event, "clientY"), index);
  return zx_bool(1);
}
static void toggle(Value ctx, Value event) {
  activate(ctx);
  zx_call(mark, rowsOf(ctx), "row", zx_get(ctx, "index"),
          zx_bool(!has(event, "shiftKey") || has(event, "ctrlKey")),
          zx_get(event, "shiftKey"));
}
static void renameItem(Value ctx) {
  activate(ctx);
  zx_call(network("remoteName"), itemOf(ctx), zxv_undefined(), zxv_undefined());
}
static Value hover(Value ctx) {
  Value pane = paneOf(ctx), tab = tabAt(pane), item = itemOf(ctx);
  int index = number(ctx, "index");
  if (zx_truth(pressed) || busy() || selected(tab, item))
    return zx_bool(0);
  Value rows = rowsAt(pane, tab, zx_get(tab, "cwd"));
  if (!zxv_equal(zx_get(rows, index), item))
    return zx_bool(0);
  zx_call(mark, rows, "row", index, zx_bool(0), zx_bool(0));
  return zx_bool(1);
}
static Value enter(Value ctx, Value event) {
  if (!has(ctx, "mounted") || zx_truth(pressed))
    return zx_bool(0);
  return zx_call(files("scheduleHover"), paneOf(ctx), zx_get(ctx, "index"),
                 event, zx_bind(hover, ctx));
}
static void leave(Value ctx) {
  zx_call(files("cancelHover"), zx_get(ctx, "index"));
}
static void cancelPress(void) { pressed = zx(""); }
static Value down(Value ctx, Value event) {
  zx_call(files("cancelHover"), -1);
  zx_call(zx_import("./interaction-state.c", "clearPrefix"));
  dragged = 0;
  cancelPress();
  Value item = itemOf(ctx);
  int mounted = has(ctx, "mounted"), button = number(event, "button");
  if (button == 1) {
    activate(ctx);
    zx_call(zx_import("./interaction-state.c", "clearClick"));
    int window = enabled(navField("middleWindow"));
    if (mounted && has(item, "link"))
      zx_call(network("openServerItems"), zx_list(item), zx_bool(0), "",
              window ? "window" : "tab");
    else if (mounted && has(item, "browse")) {
      if (window)
        zx_call(nav("openFolderWindow"), uri(item));
      else
        zx_call(network("openRemoteTab"), item,
                zx_get(tabAt(paneOf(ctx)), "cwd"));
    }
    return zx_bool(1);
  }
  if (!mounted || button != 0 || busy() ||
      (!eq(zx_get(event, "pointerType"), "touch") && !hit(ctx, event)))
    return zx_bool(0);
  pressX = number(event, "clientX");
  pressY = number(event, "clientY");
  pressed = uri(item);
  return zx_bool(1);
}
static Value move(Value ctx, Value event) {
  if (!zxv_equal(pressed, uri(itemOf(ctx))))
    return zx_bool(0);
  if (fabs(number(event, "clientX") - pressX) +
          fabs(number(event, "clientY") - pressY) >=
      10)
    dragged = 1;
  return zx_bool(dragged);
}
static Value up(Value ctx, Value event) {
  Value item = itemOf(ctx), pane = paneOf(ctx), rows = rowsOf(ctx);
  if (!has(ctx, "mounted") && number(event, "button") == 0 && !busy() &&
      (has(item, "browse") || !enabled(deviceField("deviceBusy")))) {
    activate(ctx);
    zx_call(network("openLocation"), item);
    return zx_bool(1);
  }
  if (!zxv_equal(pressed, uri(item)))
    return zx_bool(0);
  cancelPress();
  int ctrl = has(event, "ctrlKey"), shift = has(event, "shiftKey");
  if (!dragged) {
    activate(ctx);
    int repeat =
        zx_truth(zx_call(zx_import("./interaction-state.c", "clickRepeated"),
                         zx_get(tabAt(pane), "id"), pane, uri(item), event));
    if (!repeat)
      zx_call(mark, rows, "row", zx_get(ctx, "index"), zx_bool(ctrl),
              zx_bool(shift));
    if (!ctrl && !shift && !has(event, "altKey") &&
        repeat != enabled(pref("singleClick")))
      zx_call(network("openLocation"), item);
    return zx_bool(1);
  }
  zx_call(zx_import("./interaction-state.c", "clearClick"));
  Value items = has(ctx, "marked")
                    ? zx_call(zx_import("./network-rules.c", "selectedLocations"), tabAt(pane), rows)
                    : zx_list(item),
        paths = zx_array();
  int folders = 1;
  for (int i = 0; i < zx_length(items); i++) {
    Value entry = zx_get(items, i);
    push(paths, uri(entry));
    if (!has(entry, "browse") || has(entry, "file") || has(entry, "link"))
      folders = 0;
  }
  return zx_call(zx_import("./drag.c", "routeDrop"),
                 zx_props("paths", paths, "selection", items, "serverFolders",
                          zx_bool(folders), "x", zx_get(event, "clientX"), "y",
                          zx_get(event, "clientY"), "action",
                          shift ? (ctrl ? "link" : "cut") : "copy"));
}
static void click(Value ctx, Value event) {
  activate(ctx);
  if (number(event, "detail") == 0)
    zx_call(network("openLocation"), itemOf(ctx));
}
static Value resultLabel(Value tab, Value item) {
  Value search = zx_get(tab, "search"), name = zx_get(item, "name");
  if (zx_truth(search) && has(search, "remote")) {
    Value results = zx_get(search, "remote"),
          parents = zx_get(results, "parents"),
          names = zx_get(results, "names"), parent = zx_get(parents, uri(item));
    while (zx_truth(parent) && !zxv_equal(parent, zx_get(tab, "cwd")) &&
           has(names, parent)) {
      name = zx_join(zx_get(names, parent), "/", name);
      parent = zx_get(parents, parent);
    }
  }
  return name;
}
static Value pictureFor(Value item, int mounted, int size) {
  if (mounted && has(item, "file")) {
    Value image = zx_call(preview("serverThumbnail"), item);
    if (!zxv_equal(image, zxv_undefined()))
      return zx_element(
          "img",
          zx_props(
              "src", image, "width", size, "height", size, "style",
              enabled(pref("frameThumbnails"))
                  ? "border:1px solid var(--mui-divider);box-sizing:border-box;"
                  : ""),
          zx_array());
  }
  if (has(capabilities(), "icons"))
    return zx_call(zx_import("./sidebar-icon.c", "themePicture"),
                   zx_call(zx_import("./network-entry.c", "networkIcon"), item,
                           zx_bool(mounted)),
                   size, zx_bool(0));
  return zx_null();
}
static Value renderItem(Value view, double index) {
  Value pane = paneOf(view), rows = rowsOf(view), item = zx_get(rows, index),
        tab = tabAt(pane), state = zx_get(tab, "remote");
  int grid = has(view, "grid"), mounted = has(view, "mounted"),
      details = mounted && !grid, marked = selected(tab, item);
  int icons = eq(zx_get(tab, "viewMode"), "icons"),
      size = zx_number(zx_call(files("displayedIcon"), pane));
  Value ctx = zx_props("pane", pane, "rows", rows, "item", item, "index", index,
                       "mounted", zx_bool(mounted), "marked", zx_bool(marked));
  Value label = resultLabel(tab, item),
        picture = pictureFor(item, mounted, size), contents = zx_array();
  if (has(item, "link") && (has(item, "browse") || has(item, "file")) &&
      zx_truth(picture) && enabled(modelField("showEmblems")))
    picture = zx_call(zx_import("./file-row.c", "linkPicture"), picture, size);
  if (details)
    contents = zx_call(zx_import("./file-row.c", "mountedCells"), ctx, label,
                       picture, size, zx_call(files("paneWidth"), pane));
  else {
    if (grid) {
      if (!zx_truth(picture))
        picture = zx_call(zx_import("./file-row.c", "FileGlyph"),
                          zx_props("folder", zx_bool(!has(item, "file") &&
                                                     !has(item, "link"))));
      push(contents, zx_call(zx_import("./file-view.c", "file_art"), pane,
                             index, size, size, picture, ""));
    }
    Value text =
        has(view, "compact") ? zx_call(files("compactName"), label) : label;
    push(contents, zx_call(zx_import("./file-view.c", "file_label"), pane,
                           index, text, ""));
  }
  Value children = zx_array();
  if (details)
    push(children,
         zx_element("button",
                    zx_props("className", "server-select", "aria-pressed",
                             zx_bool(marked), "aria-label",
                             zx_join("Select ", zx_get(item, "name")),
                             "onClick", zx_bind(toggle, ctx)),
                    zx_list(marked ? "✓" : "○")));
  Value attrs = zx_props("role", "option", "tabIndex", -1, "id",
                         itemId(pane, index), "className",
                         grid      ? "explorer-cell-name explorer-server-cell"
                         : mounted ? "explorer-storage-name server-details"
                                   : "explorer-storage-name",
                         "aria-label", label, "aria-selected", zx_bool(marked),
                         "title", uri(item), "pointerMiddle", zx_bool(1));
  zx_set(attrs, "aria-posinset", index + 1);
  zx_set(attrs, "aria-setsize", zx_length(rows));
  zx_set(attrs, "aria-disabled",
         zx_bool(has(item, "file") ? busy()
                                   : !has(item, "browse") &&
                                         enabled(deviceField("deviceBusy"))));
  zx_set(attrs, "onPointerEnter", zx_bind(enter, ctx));
  zx_set(attrs, "onPointerLeave", zx_bind(leave, ctx));
  zx_set(attrs, "onPointerDown", zx_bind(down, ctx));
  zx_set(attrs, "onPointerCancel", zx(cancelPress));
  zx_set(attrs, "onPointerMove", zx_bind(move, ctx));
  zx_set(attrs, "onPointerUp", zx_bind(up, ctx));
  zx_set(attrs, "onClick", zx_bind(click, ctx));
  push(children, zx_element("div", attrs, contents));
  if (!mounted && !enabled(navField("split")))
    push(children,
         zx_element("span", zx_object(),
                    zx_list(has(item, "browse") ? "Browse" : "Connect")));
  if (details)
    push(children, zx_element("button",
                              zx_props("className", "server-rename", "disabled",
                                       zx_bool(busy()), "onClick",
                                       zx_bind(renameItem, ctx)),
                              zx_list("Rename…")));
  Value cls =
      zx(marked ? "explorer-storage-row marked" : "explorer-storage-row");
  if (grid)
    cls =
        zx_join("explorer-row",
                icons && !enabled(pref("beside")) ? " icon" : " compact",
                marked ? " selected" : "",
                zx_truth(state) && zxv_equal(zx_get(state, "focus"), uri(item))
                    ? " focused"
                    : "");
  Value width =
      grid && icons
          ? zx_join(zx_text(zx_call(files("iconColumnWidth"), pane)), "px;")
          : zx("100%;");
  Value style = zx_join("height:", zx_text(zx_get(view, "height")),
                        "px;box-sizing:border-box;width:", width);
  return zx_element(
      "div",
      zx_props("id",
               zx_join("network-row-", zx_text(pane), "-", zx_text(index)),
               "className", cls, "style", style, "onContextMenu",
               zx_bind(contextMenu, ctx)),
      children);
}
// The virtual list indexes horizontal groups. Compact mode indexes items
// directly.
static double rowCount(Value ctx) {
  int cols = number(ctx, "columns");
  return (zx_length(rowsOf(ctx)) + cols - 1) / cols;
}
static Value retain(Value ctx) {
  int index = number(ctx, "focused"), cols = number(ctx, "columns");
  return index < 0 ? zx_array() : zx_list(index / cols);
}
static Value rowKey(Value ctx, double row) {
  int cols = number(ctx, "columns");
  return uri(zx_get(rowsOf(ctx), row * cols));
}
static Value renderRow(Value ctx, double row) {
  int cols = number(ctx, "columns"), start = row * cols;
  Value cells = zx_array();
  for (int i = start; i < start + cols && i < zx_length(rowsOf(ctx)); i++)
    push(cells, renderItem(ctx, i));
  return zx_call(files("gridRow"), paneOf(ctx), cells);
}
static Value wheel(Value pane, Value event) {
  return zx_call(files("compactWheel"), pane, zx_bool(1), event);
}
static Value scrollingList(Value ctx) {
  Value pane = paneOf(ctx), props = zx_props("id", listId(pane)),
        wrapper = zx_object(), list;
  if (has(ctx, "compact")) {
    zx_set(props, "pane", pane);
    zx_set(props, "count", zx_length(rowsOf(ctx)));
    zx_set(props, "focused", zx_get(ctx, "focused"));
    zx_set(props, "render", zx_bind(renderItem, ctx));
    list = zx_call(files("CompactList"), props);
    zx_set(wrapper, "id", zx_join("explorer-server-columns-", zx_text(pane)));
    zx_set(wrapper, "onWheel", zx_bind(wheel, pane));
    zx_set(wrapper, "style",
           "position:relative;flex:1;min-height:0;overflow:auto;");
  } else {
    zx_set(props, "count", zx_bind(rowCount, ctx));
    zx_set(props, "rowHeight", zx_get(ctx, "height"));
    zx_set(props, "retain", zx_bind(retain, ctx));
    zx_set(props, "rowKey", zx_bind(rowKey, ctx));
    zx_set(props, "render", zx_bind(renderRow, ctx));
    list = zx_call(zx_import("ziran/ui/content.c", "ui_virtual_list"), props);
    zx_set(wrapper, "style", "position:relative;flex-shrink:0");
  }
  Value outline = read(zx_call(files("outlineSignal")));
  Value band = zx_element("div",
                          zx_props("className", "explorer-rubber-band",
                                   "aria-hidden", "true", "when",
                                   zx_bool(zxv_equal(paneOf(outline), pane)),
                                   "style", zx_get(outline, "style")),
                          zx_array());
  return zx_element("div", wrapper, zx_list(list, band));
}
static void runAction(Value action) {
  activate(action);
  zx_call(zx_get(action, "run"));
}
static void pasteFiles(void) {
  zx_call(network("pasteHere"), zxv_undefined(), zxv_undefined());
}
static void download(Value ctx) {
  activate(ctx);
  zx_call(network("downloadFiles"), zx_get(ctx, "selection"),
          zx_call(store("userFolder"), "DOWNLOAD", "Downloads"), zx_bool(0));
}
static void copyToPane(Value ctx) {
  activate(ctx);
  zx_call(nav("transferToOtherPane"), zx_bool(0));
}
static Value button(Value label, int disabled, Value handler) {
  return zx_element("button",
                    zx_props("disabled", zx_bool(disabled), "onClick", handler),
                    zx_list(label));
}
static void addAction(Value buttons, Value pane, Value label, int disabled,
                      Value run) {
  push(buttons, button(label, disabled,
                       zx_bind(runAction, zx_props("pane", pane, "run", run))));
}
static int pending(Value search) {
  return zx_truth(search) &&
         number(search, "head") < zx_length(zx_get(search, "pending"));
}
static Value controls(Value ctx, Value results, Value search,
                      int availableNetwork) {
  Value buttons = zx_array(), pane = paneOf(ctx), path = zx_get(ctx, "path"),
        discovery = read(zx_call(network("networkValue"), "discovery"));
  int working = busy(), action = enabled(zx_call(network("networkValue"), "networkAction"));
  if (!has(ctx, "mounted"))
    addAction(buttons, pane, zx("Connect to Server…"),
              !has(capabilities(), "devices") ||
                  enabled(deviceField("deviceBusy")),
              device("connectServer"));
  if (!zx_truth(results) && availableNetwork && !action &&
      !zxv_equal(discovery, path))
    addAction(buttons, pane, zx("Refresh"), 0, store("reload"));
  if (has(ctx, "mounted")) {
    addAction(buttons, pane, zx("New folder"), working,
              network("newFolderHere"));
    addAction(buttons, pane, zx("New file"), working, network("newFileHere"));
    addAction(buttons, pane, zx("Paste files"), zx_truth(discovery),
              zx(pasteFiles));
  }
  if (action)
    push(buttons, button(zx("Cancel operation"), 0, network("stopDiscovery")));
  if (zx_truth(results)) {
    if (pending(search))
      addAction(buttons, pane, zx("Stop search"), 0,
                network("stopRemoteSearch"));
    addAction(buttons, pane, zx("Close search"), 0, store("reload"));
  } else if (zxv_equal(discovery, path))
    push(buttons, button(zx("Stop discovery"), 0, network("stopDiscovery")));
  return zx_element("div", zx_props("className", "explorer-storage-row"),
                    buttons);
}
static Value selectionBar(Value pane, Value selection) {
  int count = zx_length(selection),
      disabled = !count || enabled(zx_call(network("networkValue"), "discovery"));
  Value ctx = zx_props("pane", pane, "selection", selection);
  Value buttons =
      zx_list(zx_element("span", zx_object(),
                         zx_list(zx_join(zx_text(count), " selected"))),
              button(zx("Download"), disabled, zx_bind(download, ctx)));
  if (enabled(navField("split")))
    push(buttons,
         button(zx("Copy to other pane"), disabled, zx_bind(copyToPane, ctx)));
  return zx_element(
      "div",
      zx_props("className", "explorer-storage-row", "style", "flex-wrap:wrap"),
      buttons);
}
Value Network(Value props) {
  Value pane = paneOf(props), tab = tabAt(pane), path = zx_get(tab, "cwd"),
        search = zx_get(tab, "search"), mode = zx_get(tab, "viewMode");
  Value results = zx_truth(search) ? zx_get(search, "remote") : zx_null();
  Value listing = zx_truth(results) ? results
                                    : zx_call(network("networkListing"), path),
        rows = zx_call(network("networkRows"), pane, tabAt(pane), listing);
  int mounted = has(storeField("mountedParents"), path),
      grid = mounted && !eq(mode, "list"),
      compact = mounted && eq(mode, "compact"),
      availableNetwork = has(capabilities(), "network");
  Value columns = grid ? zx_call(files("fileColumns"), pane) : zx(1),
        height = grid      ? zx_call(files("rowHeight"), pane)
                 : mounted ? zx_call(files("mountedHeight"), pane)
                           : zx(48);
  Value ctx = zx_props("pane", pane, "path", path, "rows", rows, "mounted",
                       zx_bool(mounted), "grid", zx_bool(grid), "compact",
                       zx_bool(compact), "columns", columns, "height", height);
  zx_set(ctx, "focused", focused(tab, rows));
  Value attrs = zx_props("key", path, "className", "explorer-storage", "id",
                         areaId(pane), "tabIndex", 0, "aria-label", "Network");
  zx_set(attrs, "onPointerDown", zx_bind(startBand, ctx));
  zx_set(attrs, "onPointerMove", files("moveBand"));
  zx_set(attrs, "onPointerCancel", zx(cancelBand));
  zx_set(attrs, "onPointerUp", zx(endBand));
  zx_set(attrs, "onContextMenu", zx_bind(contextMenu, ctx));
  zx_set(attrs, "onKeyDown", zx_bind(navigate, ctx));
  Value title = zx_truth(results)
                    ? zx_join(zx_get(tab, "searchQuery"), " · ",
                              zx_text(zx_length(rows)), " matches")
                    : zx_call(store("virtualName"), path);
  Value nodes = zx_list(zx_element("h2", zx_object(), zx_list(title)),
                        controls(ctx, results, search, availableNetwork));
  if (mounted) {
    push(nodes,
         selectionBar(pane, zx_call(zx_import("./network-rules.c", "selectedLocations"), tab, rows)));
    push(nodes, zx_call(zx_import("./columns.c", "ColumnEditor"), props));
    if (!grid)
      push(nodes, zx_call(files("detailHeader"), pane, zx_bool(1)));
  }
  push(nodes, scrollingList(ctx));
  if (!availableNetwork)
    push(nodes,
         zx_element(
             "p", zx_object(),
             zx_list("Network browsing requires desktop filesystem access.")));
  if (zx_truth(listing)) {
    if (has(listing, "message"))
      push(nodes,
           zx_element("p", zx_object(), zx_list(zx_get(listing, "message"))));
    else if (!zx_length(rows) && !zxv_equal(read(zx_call(network("networkValue"), "discovery")), path) &&
             !pending(search))
      push(nodes,
           zx_element("p", zx_object(),
                      zx_list(zx_truth(results) ? "No matching items."
                              : mounted ? "This folder is empty."
                                        : "No network locations found.")));
  }
  return zx_element("div", attrs, nodes);
}
