#include "menu-indices.h"
#include <math.h>
#include <zx.h>

#define read(signal) zx_get(signal, "value")
#define nav(name) zx_import("./navigation", name)
#define geom(name) zx_import("./geometry.c", name)
#define pref(name)                                                             \
  zx_call(zx_import("./preferences-state.c", "preferenceValue"), name)
#define store(name) zx_import("./store", name)
#define flag(signal) zxv_truth(read(signal))
#define num(obj, key) zx_number(zx_get(obj, key))
#define eq(value, text) zxv_equal(value, zx(text))

static Value appearance, themeProvider, previousTheme;
static Value readTheme(void) {
  return zx_call(zx_import("ziran/theme/client.c", "read_system_theme"),
                 themeProvider, previousTheme);
}
static Value themeWakes(void) {
  return zx_call(zx_import("ziran/theme/client.c", "system_theme_wakes"),
                 themeProvider);
}
static int booted, closing, restoreFocus;
static int active(void) { return zx_number(read(nav("activePane"))); }
static int split(void) { return flag(nav("split")); }
static int modal(void) {
  return zxv_truth(zx_get(read(store("dialog")), "kind")) ||
         flag(pref("preferencesOpen"));
}
static int boot(void) {
  if (booted)
    return 0;
  booted = 1;
  zx_call(zx_import("./preferences-state.c", "initializePreferences"));
  zx_call(geom("loadFrame"));
  zx_call(zx_import("./preview-pane.c", "loadPreview"));
  if (!zxv_truth(zx_call(zx_import("./startup.c", "startExplorer")))) {
    closing = 1;
    return 0;
  }
  // The restored right pane mounts after the first frame.
  restoreFocus = split() && active() == 1;
  if (!restoreFocus)
    zxv_focus(zx_join("explorer-files-", zx_text(active())));
  return 1;
}
static Value frame(double time) {
  int changed = zxv_truth(zx_method(appearance, "frame", time));
  int started = boot();
  if (closing)
    return zx_bool(0);
  if (!started && restoreFocus) {
    restoreFocus = 0;
    if (!modal())
      zx_call(nav("focusFiles"));
  }
  Value windows = zx_import("./windows.c", "tickWindows");
  Value manager = zx_import("./startup.c", "tickManager");
  if (zxv_truth(zx_call(zx_import("./resident.c", "sleeping"))))
    return zx_bool(zxv_truth(zx_call(windows, time)) ||
                   zxv_truth(zx_call(manager, time)));
  zx_call(zx_import("./session.c", "saveSession"), time);
  if (zxv_truth(zx_call(windows, time)))
    return zx_bool(1);
  // Every service must run even when an earlier one requested a redraw.
  changed |= started;
  changed |= zxv_truth(zx_call(zx_import("./bulk.c", "tickPicker"), time));
  changed |=
      zxv_truth(zx_call(zx_import("./preferences.c", "tickPreferences")));
  changed |= zxv_truth(zx_call(store("tickFilesystem"), time));
  changed |= zxv_truth(zx_call(zx_import("./startup.c", "tickStartup")));
  changed |= zxv_truth(zx_call(manager, time));
  zx_call(zx_import("./extensions.c", "tickExtensions"), time);
  Value other =
      split() ? zx_get(zx_call(nav("paneTab"), 1 - active()), "cwd") : zx("");
  changed |= zxv_truth(
      zx_call(zx_import("./network-core.c", "tickNetwork"), other,
              read(zx_call(zx_import("./preview-pane.c", "previewVisible"))), active(),
              zx_call(zx_import("./network-view.c", "visibleServerItems"))));
  Value before = zx_call(store("currentTab"));
  if (zxv_truth(zx_call(zx_import("./devices", "tickDevices"), time))) {
    changed = 1;
    Value after = zx_call(store("currentTab"));
    if ((!zxv_equal(zx_get(before, "cwd"), zx_get(after, "cwd")) ||
         !zxv_equal(zx_get(before, "id"), zx_get(after, "id"))) &&
        !modal())
      zx_call(nav("focusFiles"));
  }
  changed |= zxv_truth(zx_call(nav("tickPanes"), time));
  changed |= zxv_truth(zx_call(zx_import("./tree.c", "tickTree"), time));
  changed |= zxv_truth(zx_call(zx_import("./typeahead", "expirePrefix")));
  Value files = zx_import("./file-list.c", "tickFileList");
  changed |= zxv_truth(zx_call(files, 0));
  if (split())
    changed |= zxv_truth(zx_call(files, 1));
  else
    zx_call(zx_import("./folder-counts.c", "clearCounts"), 1);
  changed |= zxv_truth(zx_call(zx_import("./artwork.c", "tickArtwork")));
  changed |= zxv_truth(zx_call(zx_import("./drag.c", "tickDrops")));
  return zx_bool(changed);
}
static double sidebarStart = -1, splitStart = -1, pressPosition;
static int movedSplit;
static int wide(void) { return num(zxv_viewport(), "width") > 586; }
static int horizontal(void) { return flag(pref("stackPanes")) || !wide(); }
static double position(Value e) {
  return horizontal() ? num(e, "clientY") : num(e, "clientX");
}
static double ratio(void) { return zx_number(read(nav("splitRatio"))); }
static void setRatio(double value) {
  zx_set(nav("splitRatio"), "value", fmax(25, fmin(75, value)));
}
static double width(void) { return zx_number(zx_call(geom("displayedWidth"))); }
static double maximum(void) {
  return zx_number(zx_call(geom("sidebarMaximum")));
}
static void setWidth(double value) {
  zx_set(zx_call(geom("geometryValue"), "sidebarWidth"), "value", value);
}
static Value sideDown(Value e) {
  if (num(e, "button") != 0)
    return zx_bool(0);
  sidebarStart =
      zx_number(read(zx_call(geom("geometryValue"), "sidebarWidth")));
  return zx_bool(1);
}
static Value sideMove(Value e) {
  if (sidebarStart < 0)
    return zx_bool(0);
  setWidth(fmax(112, fmin(maximum(), floor(num(e, "clientX") + 3.5))));
  return zx_bool(1);
}
static void sideCancel(void) {
  if (sidebarStart >= 0)
    setWidth(sidebarStart);
  sidebarStart = -1;
}
static void sideUp(void) {
  if (sidebarStart >= 0)
    zx_call(geom("saveSidebar"));
  sidebarStart = -1;
}
static Value sideKey(Value e) {
  Value k = zx_get(e, "key");
  if (eq(k, "Home"))
    setWidth(170);
  else if (eq(k, "ArrowLeft") || eq(k, "ArrowRight"))
    setWidth(
        fmin(maximum(), fmax(112, width() + (eq(k, "ArrowLeft") ? -10 : 10))));
  else
    return zx_bool(0);
  zx_call(geom("saveSidebar"));
  return zx_bool(1);
}
static Value divider(void) {
  return zx_element(
      "div",
      zx_props("when", zx_bool(flag(store("sidebarVisible")) && wide()),
               "className", "explorer-sidebar-divider", "role", "separator",
               "aria-label", "Resize sidebar", "aria-orientation", "vertical",
               "aria-valuenow", width(), "aria-valuemin", 112, "aria-valuemax",
               maximum(), "tabIndex", 0, "onPointerDown", sideDown,
               "onPointerMove", sideMove, "onPointerUp", sideUp,
               "onPointerCancel", sideCancel, "onKeyDown", sideKey),
      zx_array());
}
static Value splitDown(Value e) {
  if (num(e, "button") != 0)
    return zx_bool(0);
  splitStart = ratio();
  pressPosition = position(e);
  movedSplit = 0;
  return zx_bool(1);
}
static Value splitMove(Value e) {
  if (splitStart < 0)
    return zx_bool(0);
  double p = position(e);
  if (!movedSplit && fabs(p - pressPosition) < 3)
    return zx_bool(1);
  movedSplit = 1;
  Value box = zxv_bounds(zx("explorer-panes"));
  if (zxv_truth(box)) {
    double fraction = horizontal() ? (p - num(box, "y")) / num(box, "height")
                                   : (p - num(box, "x")) / num(box, "width");
    setRatio(floor(fraction * 100));
  }
  return zx_bool(1);
}
static void splitCancel(void) {
  if (splitStart >= 0)
    setRatio(splitStart);
  splitStart = -1;
  zx_call(zx_import("./click", "resetClick"));
}
static Value splitUp(Value e) {
  if (splitStart < 0 || num(e, "button") != 0)
    return zx_bool(0);
  splitStart = -1;
  if (movedSplit)
    zx_call(zx_import("./click", "resetClick"));
  else if (zxv_truth(zx_call(zx_import("./click", "repeatedClick"),
                             zx_get(zx_call(store("currentTab")), "id"), -1,
                             "splitter", e)))
    setRatio(50);
  else
    return zx_bool(1);
  zx_call(zx_import("./preferences.c", "saveSplitRatio"));
  return zx_bool(1);
}
static Value splitKey(Value e) {
  Value k = zx_get(e, "key");
  if (eq(k, "Home"))
    setRatio(50);
  else if (eq(k, "ArrowLeft") || eq(k, "ArrowUp"))
    setRatio(ratio() - 5);
  else if (eq(k, "ArrowRight") || eq(k, "ArrowDown"))
    setRatio(ratio() + 5);
  else
    return zx_bool(0);
  zx_call(zx_import("./preferences.c", "saveSplitRatio"));
  return zx_bool(1);
}
static Value hidden(void) {
  return zx_element("div", zx_props("when", zx_bool(0)), zx_array());
}
static Value splitter(void) {
  if (!split())
    return hidden();
  return zx_element(
      "div",
      zx_props("className", "explorer-splitter", "role", "separator",
               "aria-label", "Resize panes", "aria-orientation",
               horizontal() ? zx("horizontal") : zx("vertical"), "title",
               "Double-click or press Home to make panes equal",
               "aria-valuenow", ratio(), "aria-valuemin", 25, "aria-valuemax",
               75, "tabIndex", 0, "onPointerDown", splitDown, "onPointerMove",
               splitMove, "onPointerUp", splitUp, "onPointerCancel",
               splitCancel, "onKeyDown", splitKey),
      zx_array());
}
static Value activate(Value index) {
  zx_call(nav("activatePane"), index);
  return zx_bool(0);
}
static Value pane(double index) {
  if (index && !split())
    return hidden();
  Value props = zx_props("pane", index);
  double basis = split() ? (index ? 100 - ratio() : ratio()) : 100;
  return zx_element(
      "div",
      zx_props("className",
               split() && active() == index ? zx("explorer-pane active")
                                            : zx("explorer-pane"),
               "style", zx_join("flex-basis:", zx_text(basis), "%;"),
               "aria-label", zx_join("Pane ", zx_text(index + 1)),
               "onPointerDown", zx_bind(activate, index)),
      zx_list(zx_call(zx_import("./pane-controls.c", "TabStrip"), props),
              zx_call(zx_import("./pane-controls.c", "FileView"), props),
              zx_call(zx_import("./pane-controls.c", "TrashActions"), props)));
}
static double lastWheel;
static Value wheel(Value e) {
  if (modal())
    return zx_bool(0);
  int ctrl = zxv_truth(zx_get(e, "ctrlKey"));
  double x = num(e, "deltaX"), y = num(e, "deltaY");
  if (flag(pref("wheelHistory")) && !ctrl &&
      !zxv_truth(zx_get(e, "shiftKey")) && !zxv_truth(zx_get(e, "altKey")) &&
      fabs(x) > fabs(y)) {
    double now = zxv_now();
    if (now - lastWheel > 250) {
      if (x < 0)
        zx_call(store("goBack"));
      else
        zx_call(store("goForward"));
    }
    lastWheel = now;
    return zx_bool(1);
  }
  if (!ctrl || !y || !flag(pref("wheelZoomEnabled")))
    return zx_bool(0);
  zx_call(store("changeZoom"), y < 0 ? 1 : -1);
  return zx_bool(1);
}
static Value drag(Value operation, Value e) {
  return zx_bool(num(e, "button") == 0 &&
                 zxv_truth(zx_call(geom("windowControl"), operation)));
}
static void control(Value op) { zx_call(geom("windowControl"), op); }
static void closeFrame(void) {
  zx_call(zx_import("./windows.c", "closeWindows"), zx_bool(0), zx_bool(0));
}
static Value button(Value title, Value glyph, Value click) {
  return zx_element(
      "button", zx_props("aria-label", title, "title", title, "onClick", click),
      zx_list(glyph));
}
static int maximized(void) {
  return zxv_truth(zx_get(zxv_viewport(), "maximized"));
}
static Value titlebar(void) {
  int max = maximized();
  return zx_element(
      "div",
      zx_props("className", "explorer-titlebar", "when",
               read(zx_call(geom("geometryValue"), "clientFrame"))),
      zx_list(zx_element(
                  "div",
                  zx_props("className", "explorer-title", "onPointerDown",
                           zx_bind(drag, "move")),
                  zx_list(zx_call(zx_import("./windows.c", "explorerTitle")))),
              button(zx("Minimize"), zx("−"), zx_bind(control, "minimize")),
              button(max ? zx("Restore") : zx("Maximize"),
                     max ? zx("❐") : zx("□"),
                     zx_bind(control, "toggleMaximize")),
              button(zx("Close window"), zx("×"), zx(closeFrame))));
}
static Value resize(void) {
  return zx_element(
      "div",
      zx_props("when",
               zx_bool(flag(zx_call(geom("geometryValue"), "clientFrame")) &&
                       !maximized()),
               "className", "explorer-resize", "title", "Resize window",
               "onPointerDown", zx_bind(drag, "resize")),
      zx_list("◢"));
}
static Value body(void) {
  int embedded = flag(zx_call(zx_import("./preview-pane.c", "previewVisible"))) &&
                 flag(zx_call(zx_import("./preview-pane.c", "embeddedPreview"))) &&
                 flag(store("sidebarVisible")) && wide();
  Value sidebar = zx_call(zx_import("./sidebar.c", "SideBar"));
  Value preview = zx_call(zx_import("./preview.c", "PreviewPane"));
  if (embedded)
    sidebar =
        zx_element("div",
                   zx_props("className", "explorer-sidebar-stack", "style",
                            zx_join("width:", zx_text(width() - 6), "px")),
                   zx_list(sidebar, preview));
  Value panes = zx_element("div",
                           zx_props("id", "explorer-panes", "className",
                                    flag(pref("stackPanes"))
                                        ? zx("explorer-panes stacked")
                                        : zx("explorer-panes")),
                           zx_list(zx_binding(pane, 0), zx_binding(splitter, 0),
                                   zx_binding(pane, 1)));
  return zx_element("div", zx_props("className", "explorer-body"),
                    zx_list(sidebar, zx_binding(divider, 0), panes,
                            embedded ? zxv_undefined() : preview));
}
static Value menu(void) {
  if (!zxv_equal(read(store("menuIndex")),
                 zx(APPLICATION_MENU)))
    return zxv_undefined();
  return zx_call(zx_import("./application-menu.c", "ApplicationMenu"),
                 zx_props("items", zx_import("./menus.c", "menuItems"), "select",
                          zx_import("./menus.c", "runMenuShortcut")));
}
static Value classes(void) {
  return zx_join(zx_method(appearance, "className"), " explorer");
}
static Value style(void) { return zx_method(appearance, "style"); }
static Value renderComponent(Value fn) { return zx_call(fn); }
#define component(module, name)                                                \
  zx_binding(renderComponent, zx_import(module, name))
Value App(void) {
  zx_call(zx_import("./store-core.c", "initializeStore"));
  zx_call(zx_import("./network-core.c", "initializeNetwork"));
  zx_load("ziran/mui/palette.css");
  zx_load("ziran/mui/foundation.css");
  zx_load("ziran/mui/typography.css");
  zx_load("ziran/mui/controls.css");
  zx_load("ziran/mui/selection.css");
  zx_load("ziran/mui/surfaces.css");
  zx_load("ziran/mui/navigation.css");
  zx_load("./places.css");
  zx_load("./marks.css");
  zx_call(zx_import("./artwork.c", "initializeArtwork"));
  zx_call(zx_import("./marks-controller.c", "initializeMarks"));
  zx_call(zx_import("./folder-counts.c", "initializeFolderCounts"));
  zx_load("ziran/ui/text-width.css");
  zx_call(zx_import("./column-state.c", "columnState"));
  zx_load("ziran/ui/dialog.css");
  zx_load("ziran/ui/popover.css");
  zx_load("./rubber-band.css");
  zx_load("ziran/mui/colors.c");
  zx_load("ziran/mui/theme.c");
  themeProvider = zxv_service("theme");
  previousTheme = zx_object();
  appearance = zx_call(zx_import("ziran/mui/system.c", "mui_system_theme"),
                       zx_object(), readTheme, themeWakes);
  Value warning = zxv_undefined();
  if (zxv_truth(zx_call(zx_import("./capabilities.c", "runsAsRoot"))))
    warning = zx_element(
        "p", zx_props("className", "explorer-root-warning", "role", "alert"),
        zx_list("Warning: you are using the root account. You may harm your "
                "system."));
  return zx_element(
      "div",
      zx_props("id", "explorer-view", "className", zx_binding(classes, 0),
               "style", zx_binding(style, 0), "tabIndex", -1, "onFrame", frame,
               "onKeyDown", zx_import("./keys.c", "handleKey"), "onWheel",
               wheel),
      zx_list(zx_binding(titlebar, 0), component("./menus.c", "MenuBar"),
              warning, component("./toolbar-view.c", "ToolBar"),
              zx_binding(body, 0), component("./pane-controls.c", "StatusBar"),
              zx_binding(resize, 0), component("./dialogs.c", "Dialogs"),
              component("./preferences-state.c", "preferencesView"),
              component("./bulk.c", "BulkRenamer"),
              component("./marks-controller.c", "MarksDialog"),
              component("./dialogs.c", "ContextMenuPanel"),
              zx_binding(menu, 0)));
}
