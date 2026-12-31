#include "menu-indices.h"
#include "menu-ui.h"
#include <math.h>

static Value expanded;
static int initialized;
static Value expansion(void) {
  if (!initialized) {
    expanded = zx_signal(zx_props("group", 0));
    initialized = 1;
  }
  return expanded;
}
static void expand(int index, Value next) {
  if (!index)
    next = zx_object();
  zx_set(next, "group", index);
  zx_set(expansion(), "value", next);
}
static Value groupId(int i) {
  return zx_join("explorer-category-", zx_text(i));
}
static Value itemId(int i) { return zx_join("explorer-command-", zx_text(i)); }
void openApplicationMenu(void) {
  expand(0, zx_null());
  zx_call(store("setMenuIndex"), APPLICATION_MENU);
  zxv_focus(groupId(1));
}
static Value isOpen(void) {
  return zx_bool(zx_number(state("menuIndex")) == APPLICATION_MENU);
}
static void closeMenu(void) { zx_call(store("setMenuIndex"), 0); }
static Value position(Value point) { return point; }
static Value menuLabel(Value item) {
  Value text = zx_get(item, "label"), access = zx_get(item, "accessKey");
  int pos =
      zx_truth(access) ? zx_number(zx_method(text, "indexOf", access)) : -1;
  if (pos < 0)
    return zx_element("span", zx_object(), zx_list(text));
  Value letter = zx_element("span", zx_props("className", "mui-access-key"),
                            zx_list(access));
  return zx_element("span", zx_object(),
                    zx_list(zx_method(text, "slice", 0, pos), letter,
                            zx_method(text, "slice", pos + 1)));
}
static int target(Value key, Value items, int index) {
  return zx_number(zx_call(zx_import("./menu-navigation.c", "menuTarget"), key,
                           items, index));
}
static int accessKey(Value event, Value items) {
  if (zx_truth(zx_get(event, "ctrlKey")))
    return -1;
  return zx_number(zx_call(zx_import("./menu-navigation.c", "menuAccess"),
                           zx_get(event, "key"), items));
}
static void back(double group) {
  expand(0, zx_null());
  zxv_focus(groupId(group));
}
static void focusFirst(Value items) {
  int first = target(zx("Home"), items, -1);
  if (first >= 0)
    zxv_focus(itemId(first));
}
static void enter(Value ctx, int index) {
  Value items = zx_call(zx_get(ctx, "items"), index);
  expand(index, zx_props("items", items, "label", category(index)));
  focusFirst(items);
}
// Reuse the command column for deeper menus, including on narrow screens.
// Retain each parent list so Left restores its exact row and provider data.
static void previous(double group) {
  Value page = read(expansion());
  Value parent = zx_get(page, "parent");
  if (!zx_truth(parent)) {
    back(group);
    return;
  }
  int index = number(page, "origin");
  expand(group, parent);
  zxv_focus(itemId(index));
}
static void clickCategory(Value ctx) { enter(ctx, number(ctx, "index")); }
static void hover(Value ctx) {
  int index = number(ctx, "index");
  if (!zx_truth(zx_get(ctx, "narrow")) &&
      number(read(expansion()), "group") != index) {
    enter(ctx, index);
    zxv_focus(groupId(index));
  }
}
static Value categoryKey(Value ctx, Value event) {
  Value groups = zx_get(ctx, "groups"), key = zx_get(event, "key");
  int index = number(ctx, "index"), match = accessKey(event, groups);
  if (match >= 0)
    enter(ctx, match + 1);
  else if (eq(key, "ArrowRight"))
    enter(ctx, index);
  else if (eq(key, "ArrowLeft"))
    expand(0, zx_null());
  else {
    int next = target(key, groups, index - 1);
    if (next < 0)
      return zx_bool(0);
    back(next + 1);
  }
  return zx_bool(1);
}
static void choose(Value ctx, int index) {
  Value item = zx_get(zx_get(ctx, "items"), index);
  Value children = zx_get(item, "submenu");
  int group = number(ctx, "group");
  if (zx_truth(children)) {
    if (zxv_value_type(children) == ZXV_FUNCTION)
      children = zx_call(children);
    expand(group, zx_props("parent", read(expansion()), "origin", index,
                           "items", children, "label", zx_get(item, "label")));
    focusFirst(children);
    return;
  }
  closeMenu();
  zx_call(zx_get(ctx, "select"), group, zx_get(item, "id"));
}
static void clickCommand(Value ctx) { choose(ctx, number(ctx, "index")); }
static Value commandKey(Value ctx, Value event) {
  Value items = zx_get(ctx, "items"), key = zx_get(event, "key");
  if (eq(key, "ArrowLeft")) {
    previous(number(ctx, "group"));
    return zx_bool(1);
  }
  int index = number(ctx, "index");
  if (eq(key, "ArrowRight") &&
      zx_truth(zx_get(zx_get(items, index), "submenu"))) {
    choose(ctx, index);
    return zx_bool(1);
  }
  int match = accessKey(event, items);
  if (match >= 0) {
    choose(ctx, match);
    return zx_bool(1);
  }
  int next = target(key, items, number(ctx, "index"));
  if (next < 0)
    return zx_bool(0);
  zxv_focus(itemId(next));
  return zx_bool(1);
}
static Value categories(Value props, int group, int narrow, int left) {
  Value groups = zx_array(), buttons = zx_array();
  for (int i = 1; i <= 6; i++) {
    Value label = category(i);
    push(groups,
         zx_props("label", label, "accessKey", zx_method(label, "charAt", 0)));
  }
  for (int i = 1; i <= 6; i++) {
    Value ctx = zx_props("groups", groups, "index", i, "narrow",
                         zx_bool(narrow), "items", zx_get(props, "items"));
    Value attrs = zx_props(
        "id", groupId(i), "role", "menuitem", "aria-haspopup", "menu",
        "aria-expanded", zx_bool(group == i), "className",
        group == i ? "explorer-menu-item active" : "explorer-menu-item",
        "onPointerMove", zx_bind(hover, ctx), "onClick",
        zx_bind(clickCategory, ctx), "onKeyDown", zx_bind(categoryKey, ctx));
    Value label =
        zx_element("span", zx_props("style", "flex:1;text-align:left"),
                   zx_list(menuLabel(zx_get(groups, i - 1))));
    push(buttons,
         zx_element("button", attrs,
                    zx_list(left ? "‹ " : "", label, left ? "" : "›")));
  }
  return buttons;
}
static Value commands(Value props, int group, int narrow) {
  Value buttons = zx_array();
  if (!group)
    return buttons;
  Value page = read(expansion()), items = zx_get(page, "items");
  if (narrow || zx_truth(zx_get(page, "parent")))
    push(buttons, zx_element("button",
                             zx_props("className", "explorer-menu-item",
                                      "onClick", zx_bind(previous, group)),
                             zx_list("‹ ", zx_get(page, "label"))));
  for (int i = 0; i < zx_length(items); i++) {
    Value item = zx_get(items, i), kind = zx_get(item, "kind"),
          checked = zx_get(item, "checked");
    if (eq(kind, "separator")) {
      push(buttons, zx_element("div",
                               zx_props("role", "separator", "className",
                                        "explorer-command-divider"),
                               zx_array()));
      continue;
    }
    Value ctx = zx_props("items", items, "index", i, "group", group, "select",
                         zx_get(props, "select"));
    Value attrs =
        zx_props("id", itemId(i), "role",
                 eq(kind, "radio")                     ? "menuitemradio"
                 : zxv_equal(checked, zxv_undefined()) ? "menuitem"
                                                       : "menuitemcheckbox",
                 "aria-checked", checked, "disabled",
                 zx_bool(zx_truth(zx_get(item, "disabled"))), "className",
                 "explorer-menu-item", "onClick", zx_bind(clickCommand, ctx),
                 "onKeyDown", zx_bind(commandKey, ctx));
    Value label =
        zx_element("span", zx_props("style", "flex:1;text-align:left"),
                   zx_list(zx_truth(checked) ? "✓ " : "", menuLabel(item)));
    Value key = zx_get(item, "accelerator");
    if (zx_truth(zx_get(item, "submenu"))) {
      zx_set(attrs, "aria-haspopup", "menu");
      key = zx("›");
    }
    push(buttons,
         zx_element(
             "button", attrs,
             zx_truth(key)
                 ? zx_list(label, zx_element("span",
                                             zx_props("className",
                                                      "mui-menu-accelerator"),
                                             zx_list(key)))
                 : zx_list(label)));
  }
  return buttons;
}
Value ApplicationMenu(Value props) {
  Value screen = zxv_viewport(),
        button = zxv_bounds(zx("explorer-menu-button"));
  double w = number(screen, "width"),
         y = zx_truth(button) ? number(button, "y") + number(button, "height")
                              : 4;
  int group = number(read(expansion()), "group"), narrow = w < 490;
  // Leave the category column under the pointer when commands expand inward.
  double full = fmin(w - 8, narrow ? 350 : 514),
         width = group ? full : fmin(full, 138),
         anchor = zx_truth(button) ? number(button, "x") : 4;
  int left =
      !narrow && zx_truth(button) && anchor > w / 2 && anchor + full > w - 4;
  double x =
      left ? fmin(w - 4, fmax(full + 4, anchor + number(button, "width"))) -
                 width
           : fmax(4, fmin(anchor, w - (narrow ? width : full) - 4));
  Value limit = zx_join(
      "max-height:", zx_text(fmax(1, number(screen, "height") - y - 8)), "px;");
  Value groups = zx_element(
      "div",
      zx_props("role", "menu", "aria-label", "Application menu", "className",
               "explorer-context-list", "when", zx_bool(!group || !narrow),
               "style", zx_join(limit, "width:138px;")),
      categories(props, group, narrow, left));
  Value list = zx_element(
      "div",
      zx_props("role", "menu", "aria-label", group ? category(group) : zx(""),
               "className", "explorer-context-list", "when", zx_bool(group > 0),
               "style", zx_join(limit, "flex:1;")),
      commands(props, group, narrow));
  Value content =
      zx_element("div", zx_props("className", "explorer-application-groups"),
                 zx_list(left ? list : groups, left ? groups : list));
  return zx_call(zx_import("ziran/ui/surfaces.c", "ui_popover"),
                 zx_props("id", "explorer-application-menu", "position",
                          zx_bind(position, zx_props("x", x, "y", y)), "open",
                          isOpen, "onClose", closeMenu, "width", width,
                          "children", zx_list(content)));
}
