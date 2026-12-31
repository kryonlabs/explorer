#include "menu-indices.h"
#include "menu-ui.h"
#include <math.h>

// Keep one MUI model for the lifetime of the popup. Its children own the
// provider results, keyboard focus and hover state of the open branch.
static Value popup, fileWidth;
static int activeGroup;
#define MENU_ID "explorer-application-menu"
#define CATEGORY_ID MENU_ID "-item-category-"

void openApplicationMenu(void) {
  popup = zx_null();
  zx_call(store("setMenuIndex"), APPLICATION_MENU);
  zxv_focus(zx(CATEGORY_ID "1"));
}
static Value isOpen(void) {
  return zx_bool(zx_number(state("menuIndex")) == APPLICATION_MENU);
}
static void closeMenu(void) { zx_call(store("setMenuIndex"), 0); }
static Value commands(Value ctx) {
  activeGroup = number(ctx, "index");
  return zx_call(zx_get(ctx, "items"), activeGroup);
}
static void choose(Value select, Value id) { zx_call(select, activeGroup, id); }
static Value rootPosition(void) {
  Value button = zxv_bounds(zx("explorer-menu-button"));
  if (!zx_truth(button))
    return zx_props("x", 4, "y", 4);
  double right = number(zxv_viewport(), "width") - 4;
  double x = fmax(4, fmin(number(button, "x"), right - 156));
  return zx_props("x", x, "y",
                  number(button, "y") + number(button, "height") + 2);
}
static Value renderMenu(Value props) {
  Value id = zx_get(props, "id"), anchor = zx_get(props, "anchor");
  zx_set(props, "className", "mui-menu explorer-compact-menu");
  zx_set(props, "onClose", closeMenu);
  if (eq(id, MENU_ID)) {
    zx_set(props, "anchor", "explorer-menu-button");
    zx_set(props, "position", rootPosition);
    Value list = zx_get(zx_get(props, "children"), "props");
    zx_set(list, "aria-label", menuText("Application menu"));
    zx_set(list, "aria-labelledby", zxv_undefined());
  } else {
    // MUI positions children for 8px insets. Align the first row with
    // its parent using our 4px inset, keeping tall menus at the top.
    Value point = zx_get(props, "position");
    if (number(point, "y") > 0)
      zx_set(point, "y", number(point, "y") + 4);
  }
  if (!eq(id, MENU_ID) &&
      zx_truth(zx_method(anchor, "startsWith", CATEGORY_ID))) {
    Value box = zxv_bounds(anchor), screen = zxv_viewport();
    if (zx_truth(box)) {
      double view = number(screen, "width"), left = number(box, "x"),
             right = left + number(box, "width");
      double width = fmin(
          view - 8, activeGroup == 1 ? zx_number(zx_call(fileWidth)) : 376);
      double x = view - right >= width || view - right >= left
                     ? fmin(right, view - width - 4)
                     : fmax(4, left - width);
      Value point = zx_get(props, "position");
      zx_set(point, "x", x);
      zx_set(props, "width", width);
    }
  }
  return zx_call(zx_import("ziran/ui/surfaces.c", "ui_popover"), props);
}
Value ApplicationMenu(Value props) {
  if (!zx_truth(popup)) {
    fileWidth = zx_get(props, "fileWidth");
    Value groups = zx_array();
    for (int i = 1; i <= 6; i++) {
      Value label = menuText(category(i)),
            ctx = zx_props("index", i, "items", zx_get(props, "items"));
      push(groups,
           zx_props("id", zx_join("category-", zx_text(i)), "label", label,
                    "accessKey",
                    i == 6 && spanishUI() ? zx("U")
                                          : zx_method(label, "charAt", 0),
                    "submenu", zx_bind(commands, ctx)));
    }
    Value options =
        zx_props("id", MENU_ID, "items", groups, "open", isOpen, "onOpenChange",
                 closeMenu, "width", 156, "onSelect",
                 zx_bind(choose, zx_get(props, "select")));
    Value menu =
        zx_call(zx_import("ziran/mui/menu.c", "mui_menu"), options, renderMenu);
    // The existing toolbar button and assigned shortcut are the triggers.
    popup = zx_get(zx_get(zx_get(menu, "children"), 0), 1);
  }
  return popup;
}
