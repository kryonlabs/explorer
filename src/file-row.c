#include "file-row.h"
#include "menu-ui.h"
#include "state-access.h"
#include <math.h>
#define model(name) zx_import("./model.c", name)
#define marks(name) zx_import("./marks-controller.c", name)
#define option(name) zx_truth(read(pref(name)))
#define has(item, key) zx_truth(zx_get(item, key))

static Value part(Value cls) {
  return zx_element("span", zx_props("className", cls), zx_array());
}

Value FileGlyph(Value props) {
  int folder = has(props, "folder");
  return zx_element("span",
                    zx_props("className", folder ? "explorer-folder-glyph"
                                                 : "explorer-file-glyph"),
                    zx_list(part(folder ? zx("explorer-folder-tab")
                                        : zx("explorer-file-line")),
                            part(folder ? zx("explorer-folder-front")
                                        : zx("explorer-file-line"))));
}

static Value toggle(Value props, Value event) {
  zx_call(nav("activatePane"), zx_get(props, "pane"));
  zx_call(store("toggleExpanded"), zx_get(props, "index"));
  zx_call(nav("focusFiles"));
  return zx_bool(1);
}
static Value press(Value event) { return zx_bool(1); }
static Value release(Value props, Value event) {
  return number(event, "button") == 0 ? toggle(props, event) : zx_bool(1);
}
static Value click(Value props, Value event) {
  return number(event, "detail") > 0 ? zx_bool(1) : toggle(props, event);
}
static Value expander(Value props, Value tab, Value entry) {
  if (!zx_truth(zx_call(store("canExpand"), tab, entry)))
    return flag("expandable") ? part(zx("explorer-indent")) : zx_null();
  int open = has(entry, "expanded");
  Value label = zx_join(open ? "Collapse " : "Expand ", zx_get(entry, "name"));
  return zx_element("button",
                    zx_props("className", "explorer-row-toggle", "aria-label",
                             label, "aria-expanded", zx_bool(open), "tabIndex",
                             -1, "onPointerDown", zxv_callback(press),
                             "onPointerUp", zx_bind(release, props), "onClick",
                             zx_bind(click, props)),
                    zx_list(open ? "▾" : "▸"));
}

static Value imageNode(Value image, int size, int thumbnail, Value entry) {
  if (!zx_truth(image) || zxv_equal(zx_get(image, "image"), zxv_undefined()))
    return FileGlyph(
        zx_props("folder", zx_bool(eq(zx_get(entry, "kind"), "dir"))));
  return zx_element(
      "img",
      zx_props(
          "src", zx_get(image, "image"), "width", size, "height", size, "style",
          thumbnail && option("frameThumbnails")
              ? "border:1px solid var(--mui-divider);box-sizing:border-box;"
              : ""),
      zx_array());
}

// Thunar draws the theme's link emblem over the target, leaving the label
// unchanged. Keep the outer allocation fixed for click and rubber-band hits.
Value linkPicture(Value picture, int size) {
  int side = fmin(size / 2, 32);
  Value emblem = zx_call(zx_import("./sidebar-icon.c", "themePicture"),
                         "emblem-symbolic-link", side, zx_bool(0));
  Value overlay =
      zx_element("span",
                 zx_props("className", "explorer-link-emblem", "style",
                          zx_join("width:", zx_text(side),
                                  "px;height:", zx_text(side), "px;")),
                 zx_list(emblem));
  return zx_element("span",
                    zx_props("className", "explorer-link-picture", "style",
                             zx_join("width:", zx_text(size),
                                     "px;height:", zx_text(size), "px;")),
                    zx_list(picture, overlay));
}

static Value detail(Value entry, Value item, Value path, Value rev, int pane,
                    int id, Value type) {
  if (zx_truth(item)) {
    if (has(item, "link") && (id == 1 || id == 6))
      return zx("");
    if (id == 1 && !has(item, "file") && option("serverFolderCounts"))
      return zx_call(zx_import("./server-preview.c", "serverCount"), item);
  } else if (id == 1 && eq(zx_get(entry, "kind"), "dir") &&
             (option("folderCounts") || option("serverFolderCounts"))) {
    return zx_call(zx_import("./folder-counts.c", "folderLabel"), pane, path,
                   rev);
  }
  return zx_call(zx_import("./column-model.c", "detailText"), entry, id, path,
                 type);
}

/* Keep the full text for width measurements and tooltips, even when only
 * the date fits. Both providers use the same order and renderer IDs. */
static Value cells(Value props, Value entry, Value path, Value rev, Value label,
                   Value type, Value children, Value item, double width,
                   int list) {
  int pane = number(props, "pane"), index = number(props, "index");
  Value fields = list ? zx_call(zx_import("./detail-header.c", "detailFields"),
                                pane, width, zx_bool(zx_truth(item)))
                      : zx_list(zx_props("id", 0, "width", 100));
  int measure = list && zx_truth(read(zx_call(zx_import("./column-state.c", "columnState"))));
  Value contents = zx_array(), metrics = zx_array();
  for (int i = 0; i < zx_length(fields); ++i) {
    Value column = zx_get(fields, i);
    int id = number(column, "id");
    Value text = id ? detail(entry, item, path, rev, pane, id, type) : label;
    if (measure)
      push(metrics, zx_call(zx_import("./column-state.c", "columnMeasure"), pane,
                            index, id, text));
    Value style = zx_join("width:", zx_text(zx_get(column, "width")), "%;");
    if (!id && has(entry, "depth"))
      style = zx_join(
          style, "padding-left:", zx_text(number(entry, "depth") * 16), "px;");
    Value attrs =
        zx_props("className", id ? "explorer-detail" : "explorer-cell-name",
                 "style", style);
    if (id || zx_truth(item))
      zx_set(attrs, "title", text);
    int date = id == 3 || id == 11 || id == 12 || id == 14 || id == 15;
    if (date && zx_number(read(modelField("dateFormat"))) != 3 &&
        width * number(column, "width") < 13500)
      text = zx_method(text, "slice", 0, 10);
    push(contents, zx_element("span", attrs, id ? zx_list(text) : children));
  }
  if (zx_length(metrics))
    push(contents,
         zx_element(
             "div",
             zx_props("style",
                      "position:absolute;width:0;height:0;overflow:hidden",
                      "aria-hidden", "true"),
             metrics));
  return contents;
}

static Value art(int pane, int index, int size, Value picture, Value badges) {
  return zx_call(zx_import("./file-view.c", "file_art"), pane, index,
                 fmax(size, zx_length(badges) * 12), size, picture, badges);
}
static Value caption(int pane, int index, Value label, Value style) {
  return zx_call(zx_import("./file-view.c", "file_label"), pane, index, label,
                 style);
}
static Value describe(Value entry) {
  return zx_call(zx_import("./file-type.c", "entryType"), entry);
}

Value mountedCells(Value props, Value label, Value picture, int size,
                   double width) {
  int pane = number(props, "pane"), index = number(props, "index");
  Value item = zx_get(props, "item"), path = zx_get(item, "uri");
  if (zx_truth(zx_method(path, "endsWith", "/")))
    path = zx_method(path, "slice", 0, -1);
  Value entry = zx_call(zx_import("./network-entry.c", "serverEntry"), item);
  Value children = zx_list(art(pane, index, size, picture, zx("")),
                           caption(pane, index, label, zx("")));
  return cells(props, entry, path, zx_get(entry, "revision"), label,
               describe(entry), children, item, width, 1);
}

Value fileRow(Value props, double width, Value attrs, Value layout,
              Value compactName) {
  int pane = number(props, "pane"), index = number(props, "index");
  Value tab = zx_call(nav("paneTab"), pane), entries = zx_get(tab, "entries"),
        entry = zx_get(entries, index);
  Value path = zx_call(store("entryPath"), tab, entry),
        mark = zx_call(marks("fileMark"), entry, path);
  Value emblems = zx_truth(read(modelField("showEmblems")))
                      ? zx_get(mark, "emblems")
                      : zx(0);
  Value badges =
            zx_call(zx_import("./marks.c", "emblemText"), emblems, zx_bool(0)),
        type = describe(entry);
  Value thumbnail = zx_call(model("showThumbnail"), entry),
        rev = artworkRevision(entry);
  Value image =
      zx_call(zx_import("./artwork.c", "artwork"), artworkPath(entry, path),
              rev, zx_call(store("iconSize"), tab), thumbnail);
  Value name = zx_get(entry, "name"),
        label = zx_truth(image) && has(image, "launcherName") &&
                        option("launcherNames")
                    ? zx_get(image, "launcherName")
                    : name;
  Value mode = zx_get(tab, "viewMode");
  int list = eq(mode, "list"), icons = eq(mode, "icons"),
      link = has(entry, "link");
  Value text = eq(mode, "compact") ? zx_call(compactName, label) : label;

  int size = zx_number(zx_get(layout, "icon"));
  Value style =
      zx_truth(read(modelField("showHighlights")))
          ? zx_call(zx_import("./marks.c", "markStyle"),
                    zx_get(mark, "foreground"), zx_get(mark, "background"))
          : zx("");
  Value children = zx_array();
  if (list)
    push(children, expander(props, tab, entry));
  Value picture = imageNode(image, size, zx_truth(thumbnail), entry);
  if (link && zx_truth(read(modelField("showEmblems"))))
    picture = linkPicture(picture, size);
  push(children, art(pane, index, size, picture, badges));
  push(children, caption(pane, index, text, style));
  Value contents = cells(props, entry, path, rev, text, type, children,
                         zx_null(), width, list);
  Value selected = zx_get(zx_get(tab, "selected"), index);
  zx_set(attrs, "id", rowId(pane, index));
  zx_set(attrs, "key", entryKey(entry, path));
  zx_set(
      attrs, "className",
      zx_join("explorer-row",
              list ? "" : (icons && !option("beside") ? " icon" : " compact"),
              zx_truth(selected) ? " selected" : "",
              number(tab, "focus") == index ? " focused" : ""));
  zx_set(attrs, "role", "option");
  zx_set(attrs, "tabIndex", -1);
  zx_set(attrs, "aria-label",
         zx_join(label, ", ", type,
                 zx_call(zx_import("./marks.c", "emblemText"), emblems,
                         zx_bool(1))));
  zx_set(attrs, "aria-selected", selected);
  zx_set(attrs, "aria-posinset", index + 1);
  zx_set(attrs, "aria-setsize", zx_length(entries));
  zx_set(attrs, "title", zx_join(name, link ? " (link)" : ""));
  style = zx_join("height:", zx_text(zx_get(layout, "height")), "px;");
  if (icons)
    style = zx_join(style, "width:", zx_text(zx_get(layout, "width")), "px;");
  zx_set(attrs, "style", style);
  zx_set(attrs, "pointerMiddle", zx_bool(1));
  return zx_element("div", attrs, contents);
}
