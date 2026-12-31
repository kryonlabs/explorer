#include "file-row.h"
#include "state-access.h"
#include "view-controls.h"
#define files(name) zx_import("./file-list.c", name)
#define view(name) zx_import("./file-view.c", name)
#define pane(ctx) zx_get(ctx, "pane")
#define rows(ctx) zx_get(ctx, "rows")
#define item(ctx, i) zx_get(zx_get(rows(ctx), i), "device")
#define identity(ctx, i) zx_get(zx_get(rows(ctx), i), "uri")

// Use the URI-keyed selection model for virtual locations. Drives never enter
// the directory's entries or file selection, even for mounted local paths.
static Value drives(void) {
  Value root = zx_props("path", "/", "name", menuText("File System"));
  Value result = zx_list(zx_props("uri", "/", "device", root)),
        paths = zx_list("/");
  for (int pass = 0; pass < 2; pass++) {
    Value list =
        pass ? read(deviceField("volumes")) : read(deviceField("devices"));
    for (int i = 0; i < zx_length(list); i++) {
      Value d = zx_get(list, i), path = zx_get(d, "path");
      if (zx_truth(path)) {
        if (zx_number(zx_method(paths, "indexOf", path)) >= 0)
          continue;
        push(paths, path);
      }
      Value key = pass ? path : zx_join("device:", zx_text(zx_get(d, "id")));
      push(result, zx_props("uri", key, "device", d));
    }
  }
  return result;
}
// Count mountable items, not the contents or capacity of the mounted volumes.
Value computerStatus(Value tab, Value fields) {
  Value list = drives(), selection = zx_get(tab, "remote"),
        selected = zx_array();
  if (zx_truth(selection)) {
    Value marks = zx_get(selection, "selected");
    for (int i = 0; i < zx_length(list); i++) {
      Value row = zx_get(list, i);
      if (field(marks, zx_get(row, "uri")))
        push(selected, row);
    }
  }
  int n = zx_length(selected);
  if (n == 1 && (field(fields, 0) || field(fields, 1))) {
    Value row = zx_get(selected, 0),
          name = zx_get(zx_get(row, "device"), "name");
    Value label = zx("");
    if (field(fields, 0)) {
      // The Computer backend exposes the filesystem as computer:///root.link.
      label = zx_join("\"", name, "\"",
                      eq(zx_get(row, "uri"), "/") ? " (root.link)" : "");
    }
    return field(fields, 1) ? zx_join(label, zx_truth(label) ? " | " : "",
                                      menuText("mountable"))
                            : label;
  }
  if (n && !spanishUI())
    return zx_join(zx_text(n), " selected");
  int count = n ? n : zx_length(list);
  Value total =
      zx_join(zx_text(count), " ", menuText(count == 1 ? "file" : "files"));
  if (n)
    return zx_join(menuText("Selection"), ": ", total);
  return zx_join(total,
                 field(fields, 2) || field(fields, 3) ? ": 0 bytes" : "");
}
static void selectDrive(Value ctx, Value mode, int i, int ctrl, int shift) {
  zx_call(nav("activatePane"), pane(ctx));
  zx_call(network("markLocations"), rows(ctx), mode, i, zx_bool(ctrl),
          zx_bool(shift));
  if (i >= 0)
    zxv_focus(rowId(number(ctx, "pane"), i));
  else
    zx_call(nav("focusFiles"));
}
static void openDrive(Value ctx, int i, Value destination) {
  Value d = item(ctx, i);
  if (!field(d, "path") && !field(d, "uri") &&
      (!field(d, "canMount") || enabled(deviceField("deviceBusy"))))
    return;
  zx_call(nav("activatePane"), pane(ctx));
  zx_call(device("openDevice"), d, destination);
  zx_call(nav("focusFiles"));
}
static Value keyDown(Value ctx, Value e) {
  Value key = zx_get(e, "key"),
        action = zx_call(zx_import("./list-input.c", "listKeyAction"), e,
                         zx_get(ctx, "mode"));
  int ctrl = field(e, "ctrlKey"), shift = field(e, "shiftKey"),
      i = number(ctx, "focus");
  if (eq(key, "Escape") && zx_truth(zx_call(files("finishBand"), zx_bool(1))))
    return zx_bool(1);
  if (ctrl && (eq(key, "a") || eq(key, "A")) && !field(e, "altKey"))
    selectDrive(ctx, zx(shift ? "none" : "all"), -1, 0, 0);
  else if (eq(key, "Escape") && !flag("busy"))
    selectDrive(ctx, zx("none"), -1, 0, 0);
  else if (eq(action, "pass"))
    return zx_bool(0);
  else if (eq(action, "open")) {
    if (i >= 0)
      openDrive(ctx, i, zx(ctrl ? "tab" : "current"));
  } else if (eq(action, "menu") || eq(action, "space"))
    selectDrive(ctx, zx("row"), i < 0 ? 0 : i, eq(action, "space"), shift);
  else if (eq(action, "move")) {
    int target = zx_number(
        zx_call(files("fileTarget"), pane(ctx), key, i, zx_length(rows(ctx)),
                zx_get(ctx, "columns"), zx_get(ctx, "height"),
                zx_bool(eq(zx_get(ctx, "mode"), "compact"))));
    selectDrive(ctx, zx(ctrl ? "focus" : "row"), target, ctrl, shift);
  }
  return zx_bool(1);
}
static Value sameDrives(Value ctx) {
  Value list = drives();
  if (zx_length(list) != zx_length(rows(ctx)))
    return zx_bool(0);
  for (int i = 0; i < zx_length(list); i++)
    if (!zxv_equal(zx_get(zx_get(list, i), "uri"), identity(ctx, i)))
      return zx_bool(0);
  return zx_bool(1);
}
static Value press(Value pos, Value e) {
  Value ctx = zx_get(pos, "ctx");
  int i = number(pos, "index");
  if (number(e, "button") != 0 || eq(zx_get(e, "pointerType"), "touch") ||
      (i >= 0 &&
       zx_truth(zx_call(view("file_hit"), pane(ctx), i, zx_get(e, "clientX"),
                        zx_get(e, "clientY"), 1, 1))))
    return zx_bool(1);
  return zx_call(zx_import("./network-view.c", "locationBand"), ctx, e,
                 zx_bind(sameDrives, ctx), zx_bool(1));
}
static Value cancelBand(void) {
  return zx_call(files("finishBand"), zx_bool(1));
}
static Value clear(Value ctx, Value e) {
  zx_call(zx_import("./interaction-state.c", "clearClick"));
  selectDrive(ctx, zx("none"), -1, 0, 0);
  return zx_bool(1);
}
static Value release(Value pos, Value e) {
  Value ctx = zx_get(pos, "ctx");
  int i = number(pos, "index"), button = number(e, "button");
  zx_call(files("moveBand"), e);
  if (zx_truth(zx_call(files("finishBand"), zx_bool(0))) || i < 0)
    return zx_bool(1);
  if (!zx_truth(zx_call(view("file_hit"), pane(ctx), i, zx_get(e, "clientX"),
                        zx_get(e, "clientY"), 1, 1)))
    return clear(ctx, e);
  if (button == 1)
    openDrive(ctx, i, zx(enabled(navField("middleWindow")) ? "window" : "tab"));
  else if (button == 0) {
    int ctrl = field(e, "ctrlKey"), shift = field(e, "shiftKey");
    int repeat = zx_truth(zx_call(
        zx_import("./interaction-state.c", "clickRepeated"), zx_get(ctx, "tab"),
        pane(ctx), zx_join("computer:///", identity(ctx, i)), e));
    selectDrive(ctx, zx("row"), i, ctrl, shift);
    if (repeat || (enabled(pref("singleClick")) && !ctrl && !shift &&
                   !field(e, "altKey")))
      openDrive(ctx, i, zx("current"));
  }
  return zx_bool(1);
}
static Value options(Value pos, Value e) {
  selectDrive(zx_get(pos, "ctx"), zx("row"), number(pos, "index"), 0, 0);
  return zx_bool(1);
}
static Value capacity(Value d) {
  Value volumes = read(deviceField("volumes"));
  for (int i = 0; i < zx_length(volumes); i++) {
    Value v = zx_get(volumes, i);
    if (!zxv_equal(zx_get(d, "path"), zx_get(v, "path")) ||
        !(number(v, "size") > 0))
      continue;
    Value format = zx_import("./model.c", "formatSize");
    double freeBytes = number(v, "free"), total = number(v, "size");
    Value used = zx_call(format, total - freeBytes),
          free = zx_call(format, freeBytes);
    return zx_join(zx_method(used, "replace", ".", menuText(".")), " ",
                   menuText("used"), " | ",
                   zx_method(free, "replace", ".", menuText(".")), " ",
                   menuText("free"));
  }
  return zx("");
}
static Value detail(Value label, Value width) {
  return zx_element(
      "span", zx_props("className", "explorer-drive-detail", "style", width),
      zx_list(label));
}
static Value cell(Value ctx, double index) {
  int i = index, p = number(ctx, "pane"), size = number(ctx, "size");
  Value d = item(ctx, i), name = zx_get(d, "name"), mode = zx_get(ctx, "mode"),
        key = identity(ctx, i);
  int icons = eq(mode, "icons"), list = eq(mode, "list"),
      marked = field(zx_get(ctx, "selected"), key);
  Value icon = field(d, "uri")        ? zx("folder-remote")
               : field(d, "canEject") ? zx("drive-removable-media")
                                      : zx("drive-harddisk");
  Value picture = zx_call(zx_import("./sidebar-icon.c", "themePicture"), icon,
                          size, zx_bool(0));
  Value art = zx_call(view("file_art"), p, i, size, size, picture, ""),
        label = zx_call(view("file_label"), p, i, name, "");
  Value children = zx_list(zx_element(
      "div", zx_props("className", "explorer-cell-name"), zx_list(art, label)));
  Value location =
      field(d, "path") ? zx_get(d, "path")
      : field(d, "uri")
          ? zx_get(d, "uri")
          : menuText(field(d, "mounted") ? "Mounted" : "Not mounted");
  if (list) {
    push(children, detail(capacity(d), zx("width:35%")));
    push(children,
         detail(i == 0 ? menuText("System Drive")
                : field(d, "mounted") || field(d, "path") || field(d, "uri")
                    ? menuText("Volume")
                    : menuText("Not mounted"),
                zx("width:14%")));
    push(children, detail(menuText("Unknown"), zx("width:13%")));
  }
  Value style = zx_join("height:", zx_text(zx_get(ctx, "height")), "px;");
  if (icons)
    style = zx_join(style, "width:", zx_text(zx_get(ctx, "width")), "px;");
  Value cls = zx_join("explorer-row",
                      list                                ? " drive-list"
                      : icons && !enabled(pref("beside")) ? " icon"
                                                          : " compact",
                      marked ? " selected" : "",
                      number(ctx, "focus") == i ? " focused" : "");
  Value pos = zx_props("ctx", ctx, "index", i);
  Value attrs = zx_props(
      "id", rowId(p, i), "key", key, "className", cls, "style", style, "role",
      "option", "aria-selected", zx_bool(marked), "aria-label", name, "title",
      location, "tabIndex", -1, "pointerMiddle", zx_bool(1), "onPointerDown",
      zx_bind(press, pos), "onPointerMove", files("moveBand"),
      "onPointerCancel", zxv_callback(cancelBand), "onPointerUp",
      zx_bind(release, pos), "onContextMenu", zx_bind(options, pos));
  return zx_element("div", attrs, children);
}
static Value listing(Value ctx) {
  Value id = zx_join("explorer-list-", zx_text(pane(ctx)));
  int count = zx_length(rows(ctx)), columns = number(ctx, "columns");
  if (eq(zx_get(ctx, "mode"), "compact"))
    return zx_call(files("CompactList"),
                   zx_props("id", id, "pane", pane(ctx), "count", count,
                            "focused", zx_get(ctx, "focus"), "render",
                            zx_bind(cell, ctx)));
  Value lines = zx_array();
  for (int i = 0; i < count;) {
    Value cells = zx_array();
    for (int j = 0; j < columns && i < count; j++, i++)
      push(cells, cell(ctx, i));
    push(lines, zx_call(files("gridRow"), pane(ctx), cells));
  }
  return zx_element("div", zx_props("id", id), lines);
}
static Value wheel(Value p, Value e) {
  return zx_call(files("compactWheel"), p, zx_bool(0), e);
}
static void runAction(Value args) {
  zx_call(nav("activatePane"), pane(args));
  zx_call(device("deviceAction"), zx_get(args, "device"),
          zx_get(args, "action"));
}
static Value actionButton(Value ctx, Value d, Value action, Value label) {
  Value args = zx_props("pane", pane(ctx), "device", d, "action", action);
  return zx_element(
      "button",
      zx_props("onClick", zx_bind(runAction, args), "disabled",
               zx_bool(flag("busy") || enabled(deviceField("deviceBusy")))),
      zx_list(label));
}
Value Computer(Value props) {
  Value p = pane(props), tab = zx_call(nav("paneTab"), p),
        mode = zx_get(tab, "viewMode"), selection = zx_get(tab, "remote"),
        list = drives();
  Value selected =
      zx_truth(selection) ? zx_get(selection, "selected") : zx_object();
  int focus = -1;
  if (zx_truth(selection))
    for (int i = 0; i < zx_length(list); i++)
      if (zxv_equal(zx_get(selection, "focus"), zx_get(zx_get(list, i), "uri")))
        focus = i;
  Value ctx = zx_props("pane", p, "tab", zx_get(tab, "id"), "rows", list,
                       "selected", selected, "focus", focus, "mode", mode,
                       "height", zx_call(files("rowHeight"), p), "columns",
                       zx_call(files("fileColumns"), p), "size",
                       zx_call(files("displayedIcon"), p), "width",
                       zx_call(files("iconColumnWidth"), p));
  Value background = zx_props("ctx", ctx, "index", -1);
  Value attrs = zx_props(
      "id", zx_join("explorer-files-", zx_text(p)), "className",
      "explorer-rows explorer-drives", "tabIndex", 0, "role", "listbox",
      "aria-label", menuText("Computer"), "aria-multiselectable", "true",
      "onKeyDown", zx_bind(keyDown, ctx), "onWheel", zx_bind(wheel, p),
      "onPointerDown", zx_bind(press, background), "onPointerMove",
      files("moveBand"), "onPointerCancel", zxv_callback(cancelBand),
      "onPointerUp", zx_bind(release, background));
  Value body = zx_array();
  if (eq(mode, "list"))
    push(body, zx_element(
                   "div", zx_props("className", "explorer-header drive-header"),
                   zx_list(detail(zx("Name"), zx("width:38%")),
                           detail(zx("Size"), zx("width:35%")),
                           detail(zx("Type"), zx("width:14%")),
                           detail(zx("Date Modified"), zx("width:13%")))));
  Value line = read(zx_call(files("outlineSignal")));
  Value border = zx_element(
      "div",
      zx_props("className", "explorer-rubber-band", "aria-hidden", "true",
               "when", zx_bool(zxv_equal(zx_get(line, "pane"), p)), "style",
               zx_get(line, "style")),
      zx_array());
  push(body, zx_element("div", attrs, zx_list(listing(ctx), border)));
  if (focus >= 0 && field(selected, identity(ctx, focus))) {
    Value d = item(ctx, focus), buttons = zx_array();
    if (field(d, "canMount"))
      push(buttons, actionButton(ctx, d, zx("mount"), zx("Mount")));
    if (field(d, "canUnmount"))
      push(buttons, actionButton(ctx, d, zx("unmount"), zx("Unmount")));
    if (field(d, "canEject"))
      push(buttons,
           actionButton(ctx, d, zx("eject"), zx_call(device("ejectLabel"), d)));
    if (zx_length(buttons))
      push(body,
           zx_element("div", zx_props("className", "explorer-trash-actions"),
                      buttons));
  }
  return zx_element("div", zx_props("className", "explorer-fileview"), body);
}
