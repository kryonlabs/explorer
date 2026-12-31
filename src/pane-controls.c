#include "state-access.h"
#include "view-controls.h"

static Value pressed, destination;
static int initialized;
static Value tabAt(Value event) {
  Value pixel = pointerPixel(event);
  int count = enabled(navField("split")) ? 2 : 1;
  for (int pane = 0; pane < count; pane++) {
    Value list = zx_call(nav("paneTabs"), pane);
    for (int i = 0; i < zx_length(list); i++) {
      Value id = zx_get(zx_get(list, i), "id");
      if (hits(pixel, zx_join("explorer-tab-", id)))
        return id;
    }
  }
  return zx("");
}
static int indexOfTab(Value list, Value id) {
  for (int i = 0; i < zx_length(list); i++)
    if (zxv_equal(zx_get(zx_get(list, i), "id"), id))
      return i;
  return -1;
}
static void endDrag(void) {
  pressed = zx("");
  setValue(destination, "");
}
// Resolve both indices on release. Tabs can move or close during a drag.
static void dropTab(int pane, Value id, Value target) {
  if (!zx_truth(target))
    return;
  zx_call(nav("activatePane"), pane);
  Value list = state("tabs");
  int from = indexOfTab(list, id);
  if (from < 0)
    return;
  zx_call(store("selectTab"), from);
  int to = indexOfTab(list, target);
  if (to >= 0) {
    zx_call(store("moveTab"), to - from);
    return;
  }
  if (!enabled(navField("split")))
    return;
  to = indexOfTab(zx_call(nav("paneTabs"), 1 - pane), target);
  if (to < 0)
    return;
  zx_call(nav("moveTabToOtherPane"));
  if (zxv_equal(zx_get(current(), "id"), id))
    zx_call(store("moveTab"), to - zx_number(state("active")));
}
static void selectTab(Value ctx) {
  zx_call(nav("activatePane"), zx_get(ctx, "pane"));
  zx_call(store("selectTab"), zx_get(ctx, "index"));
}
static Value tabMenu(Value ctx, Value event) {
  selectTab(ctx);
  return contextMenu(event, number(ctx, "index"), zx("tabs"));
}
static Value closeTab(Value ctx) {
  zx_call(nav("closeTabAt"), zx_get(ctx, "pane"), zx_get(ctx, "index"));
  return zx_bool(1);
}
static Value down(Value ctx, Value event) {
  int button = number(event, "button");
  if (button == 0) {
    pressed = zx_get(ctx, "id");
    return zx_bool(1);
  }
  if (button == 1 && enabled(pref("middleClose")))
    return closeTab(ctx);
  return zx_bool(0);
}
static Value move(Value id, Value event) {
  if (!zxv_equal(pressed, id))
    return zx_bool(0);
  Value target = tabAt(event);
  setValue(destination, zxv_equal(target, id) ? zx("") : target);
  return zx_bool(1);
}
static Value up(Value ctx, Value event) {
  Value id = zx_get(ctx, "id");
  if (number(event, "button") == 0 && zxv_equal(pressed, id)) {
    Value target = tabAt(event);
    endDrag();
    dropTab(number(ctx, "pane"), id, target);
  }
  return zx_bool(1);
}
static Value click(Value ctx, Value event) {
  if (!(number(event, "detail") > 0))
    selectTab(ctx);
  return zx_bool(1);
}
static void addTab(double pane) {
  zx_call(nav("activatePane"), pane);
  zx_call(store("newTab"));
}
Value TabStrip(Value props) {
  if (!initialized) {
    pressed = zx("");
    destination = zx_signal("");
    initialized = 1;
  }
  int pane = number(props, "pane"),
      active = zx_number(zx_call(nav("paneActive"), pane));
  Value list = zx_call(nav("paneTabs"), pane), body = zx_array();
  for (int i = 0; i < zx_length(list); i++) {
    Value tab = zx_get(list, i), id = zx_get(tab, "id"),
          cwd = zx_get(tab, "cwd"),
          ctx = zx_props("id", id, "pane", pane, "index", i);
    Value name = zx_call(store("virtualName"), cwd);
    if (!zx_truth(name))
      name = enabled(pref("fullTabPaths"))
                 ? cwd
                 : zx_call(zx_import("./model.c", "baseName"), cwd);
    Value attrs = zx_props(
        "role", "tab", "title", cwd, "onContextMenu", zx_bind(tabMenu, ctx),
        "pointerMiddle", zx_bool(1), "onPointerDown", zx_bind(down, ctx),
        "onPointerMove", zx_bind(move, id), "onPointerCancel", endDrag,
        "onPointerUp", zx_bind(up, ctx), "aria-selected", zx_bool(i == active),
        "className", "explorer-tab-label", "onClick", zx_bind(click, ctx));
    Value label = zx_element("button", attrs, zx_list(name)),
          close = zx_element("button",
                             zx_props("className", "explorer-tab-close",
                                      "aria-label", "Close tab", "onClick",
                                      zx_bind(closeTab, ctx)),
                             zx_list("×"));
    Value classes =
        zx_join(i == active ? "explorer-tab active" : "explorer-tab",
                zxv_equal(read(destination), id) ? " destination" : "");
    push(body, zx_element("div",
                          zx_props("key", id, "id",
                                   zx_join("explorer-tab-", id), "className",
                                   classes, "onClick", zx_bind(selectTab, ctx)),
                          zx_list(label, close)));
  }
  push(body, zx_element("button",
                        zx_props("className", "explorer-tab-new", "aria-label",
                                 "New tab", "onClick", zx_bind(addTab, pane)),
                        zx_list("+")));
  return zx_element(
      "div",
      zx_props("className", "explorer-tabstrip", "when",
               zx_bool(enabled(pref("alwaysTabs")) || zx_length(list) > 1 ||
                       enabled(navField("split"))),
               "role", "tablist", "aria-label",
               zx_join("Pane ", zx_text(pane + 1), " tabs")),
      body);
}

static int selected(Value tab) {
  return zx_number(zx_method(zx_get(tab, "selected"), "indexOf", zx_bool(1))) >=
         0;
}
static void restore(double pane) {
  zx_call(nav("activatePane"), pane);
  if (zx_truth(zx_call(store("isTrash"))) && selected(current()))
    zx_call(store("restoreSelected"));
}
static void empty(double pane) {
  zx_call(nav("activatePane"), pane);
  if (zx_truth(zx_call(store("isTrash"))))
    zx_call(store("emptyTrash"));
}
Value TrashActions(Value props) {
  Value pane = zx_get(props, "pane"), tab = zx_call(nav("paneTab"), pane);
  if (!zx_truth(zx_call(store("isTrashPath"), zx_get(tab, "cwd"))))
    return zx_element("div", zx_props("when", zx_bool(0)), zx_array());
  Value restoreButton =
      zx_element("button",
                 zx_props("disabled", zx_bool(flag("busy") || !selected(tab)),
                          "onClick", zx_bind(restore, pane)),
                 zx_list("Restore selected items"));
  Value emptyButton = zx_element(
      "button",
      zx_props("disabled",
               zx_bool(flag("busy") || !zx_length(zx_get(tab, "entries"))),
               "onClick", zx_bind(empty, pane)),
      zx_list("Empty Trash…"));
  return zx_element("div",
                    zx_props("className", "explorer-trash-actions", "role",
                             "group", "aria-label", "Trash actions"),
                    zx_list(restoreButton, emptyButton));
}
Value FileView(Value props) {
  Value cwd = zx_get(zx_call(nav("paneTab"), zx_get(props, "pane")), "cwd");
  if (zx_truth(zx_call(store("isNetwork"), cwd)))
    return zx_call(zx_import("./network-view.c", "Network"), props);
  if (zxv_equal(cwd, storeField("COMPUTER")))
    return zx_call(zx_import("./computer.c", "Computer"), props);
  return zx_call(zx_import("./file-list.c", "FileList"), props);
}

static Value statusMenu(Value event) {
  return contextMenu(event, -1, zx("status"));
}
static void cancel(void) { zx_call(store("cancelOperation")); }
static Value statusText(Value cwd, Value hint, Value fields, int visible) {
  if (flag("error"))
    return state("error");
  if (flag("busy"))
    return state("progress");
  if (flag("menuIndex")) {
    Value command = read(zx_call(zx_import("./menus.c", "menuHint")));
    if (zx_truth(command))
      return command;
  }
  if (zx_truth(hint))
    return hint;
  Value text = state("status");
  if (zxv_equal(cwd, storeField("COMPUTER")) &&
      (!zx_truth(text) || eq(text, "Computer")))
    return zx_call(zx_import("./computer.c", "computerStatus"), current(),
                   fields);
  if (field(storeField("mountedParents"), cwd))
    return zx_truth(text) ? text
                          : zx_call(network("mountedListingMessage"),
                                    read(navField("activePane")));
  if (visible && field(fields, 8))
    return zx_join(text, zx_call(zx_import("./artwork.c", "imageDimensions")));
  return text;
}
#define statusButton(show, action, label)                                      \
  zx_element("button",                                                         \
             zx_props("className", "explorer-tool", "when", zx_bool(show),     \
                      "onClick", action),                                      \
             zx_list(label))
Value StatusBar(void) {
  Value cwd = zx_get(current(), "cwd"), fields = state("statusFields"),
        hint = read(zx_call(zx_import("./interaction-state.c", "prefixHint")));
  int visible = enabled(pref("statusbarVisible")),
      queued = zx_length(state("queued")), busy = flag("busy"),
      deviceBusy = enabled(deviceField("deviceBusy")),
      second = flag("secondProgress");
  Value text = zx_element(
      "span",
      zx_props("role", "status", "aria-live", "polite", "className",
               flag("error") ? "explorer-status error" : "explorer-status"),
      zx_list(statusText(cwd, hint, fields, visible)));
  Value freeSpace = field(fields, 6)
                        ? zx_call(device("freeSpace"), cwd,
                                  zx_call(network("serverSpace"), cwd))
                        : zx("");
  // Resolve the path cap against the window, before flex measures the label.
  Value limit = zx_join(
      "max-width:", zx_text(number(zxv_viewport(), "width") * 0.45), "px");
  Value children =
      zx_list(text,
              statusButton(second || queued, store("showOperations"),
                           second ? zx("2 active")
                                  : zx_join(zx_text(queued), " waiting")),
              statusButton(busy, store("togglePause"),
                           flag("paused") ? "Resume" : "Pause"),
              statusButton(busy, cancel, "Cancel operation"),
              statusButton(deviceBusy, device("cancelDevice"),
                           "Cancel device operation"),
              zx_element("span", zx_props("className", "explorer-free-space"),
                         zx_list(freeSpace)),
              zx_element("span",
                         zx_props("className", "explorer-status-path", "style",
                                  limit, "when", zx_get(fields, 7)),
                         zx_list(cwd)));
  return zx_element("div",
                    zx_props("className", "explorer-statusbar", "onContextMenu",
                             statusMenu, "when",
                             zx_bool(visible || zx_truth(hint) || busy ||
                                     queued || deviceBusy || flag("error"))),
                    children);
}
