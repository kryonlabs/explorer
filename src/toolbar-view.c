#include "menu-ui.h"
#define location(name) zx_import("./location", name)
#define theme(name, size)                                                      \
  zx_call(zx_import("./sidebar-icon", "themePicture"), name, size,             \
          read(pref("symbolicToolbar")))

static void runCustom(Value action) {
  zx_call(zx_import("./run-action", "runAction"), action, -1);
}
static Value actionButton(Value key, int size) {
  Value actions = zx_call(zx_import("./actions", "folderActions"));
  for (int i = 0; i < zx_length(actions); i++) {
    Value action = zx_get(actions, i);
    if (!zxv_equal(zx_get(action, "id"), key))
      continue;
    Value name = zx_get(action, "name"), icon = zx_get(action, "icon"),
          desc = zx_get(action, "description"),
          binding = zx_get(action, "shortcut");
    Value image =
        zx_truth(icon)
            ? zx_call(zx_import("./artwork", "sidebarImage"), icon, size)
            : zxv_undefined();
    int named = zxv_equal(image, zxv_undefined());
    Value title = zx_truth(desc) ? desc : name;
    if (zx_truth(binding))
      title = zx_join(title, "  ", binding);
    Value selection = zx_call(zx_import("./run-action", "actionSelection"), -1);
    int enabled = zx_truth(
        zx_call(zx_import("./actions", "actionMatches"), action, selection));
    Value content =
        named ? name
              : zx_element("img",
                           zx_props("src", image, "width", size, "height", size,
                                    "aria-hidden", "true"),
                           zx_array());
    return zx_element(
        "button",
        zx_props("className", named ? "explorer-tool named" : "explorer-tool",
                 "aria-label", name, "title", title, "disabled",
                 zx_bool(!enabled), "onClick", zx_bind(runCustom, action)),
        zx_list(content));
  }
  return zx_null();
}
static Value history(Value side, Value event) {
  zx_call(store("openContextMenu"), zx_get(event, "clientX"),
          zx_get(event, "clientY"), -1, side);
  return zx_bool(1);
}
static Value constant(Value value) { return value; }
static Value builtin(Value label, int size) {
  int home = eq(label, "Home");
  Value icon = zx_call(zx_import("ziran/icons/catalog", "iconNamed"),
                       home ? "home" : "trash");
  Value id = zx_truth(icon) ? zx_get(icon, "id") : zx(0);
  return zx_call(zx_import("ziran/icons/icon", "Icon"),
                 zx_props("id", zx_bind(constant, id), "size",
                          size + (home ? 2 : 0), "label",
                          zx_bind(constant, label)));
}
static void activateTool(Value id) {
  if (eq(id, "Back"))
    zx_call(store("goBack"));
  else if (eq(id, "Forward"))
    zx_call(store("goForward"));
  else if (eq(id, "Up"))
    zx_call(store("goUp"));
  else if (eq(id, "Home"))
    zx_call(store("goHome"));
  else if (eq(id, "Reload"))
    zx_call(store("reload"));
  else if (eq(id, "Search"))
    zx_call(store("openPrompt"), "search", "");
  else if (eq(id, "Icons"))
    zx_call(store("setViewMode"), "icons");
  else if (eq(id, "Detailed list"))
    zx_call(store("setViewMode"), "list");
  else if (eq(id, "Compact"))
    zx_call(store("setViewMode"), "compact");
  else if (eq(id, "New tab"))
    zx_call(store("newTab"));
  else if (eq(id, "New folder"))
    zx_call(network("newFolderHere"));
  else if (eq(id, "Split view"))
    zx_call(nav("requestSplit"));
  else if (eq(id, "Hidden files"))
    zx_call(store("toggleHidden"));
  else if (eq(id, "Terminal"))
    zx_call(store("openTerminalHere"), -1);
  else if (eq(id, "Undo"))
    zx_call(store("undo"));
  else if (eq(id, "Redo"))
    zx_call(store("redo"));
  else if (eq(id, "New window"))
    zx_call(nav("newWindow"), zx_bool(0));
  else if (eq(id, "Menu"))
    zx_call(zx_import("./application-menu", "openApplicationMenu"));
  else if (eq(id, "Trash"))
    zx_call(store("showTrash"));
  else
    zx_call(store("changeZoom"), eq(id, "Zoom in")    ? 1
                                 : eq(id, "Zoom out") ? -1
                                                      : 0);
}

typedef struct {
  const char *id, *binding, *icon, *glyph;
} Tool;
static const Tool tools[] = {{"Back", "Alt+ArrowLeft", "go-previous", "‹"},
                             {"Forward", "Alt+ArrowRight", "go-next", "›"},
                             {"Up", "Alt+ArrowUp", "go-up", "↑"},
                             {"Home", "Alt+Home", "go-home", ""},
                             {"Reload", "F5", "view-refresh", "↻"},
                             {"Search", "Ctrl+F", "system-search", "⌕"},
                             {"Icons", "Ctrl+1", "view-grid", "⊞"},
                             {"Detailed list", "Ctrl+2", "view-list", "☰"},
                             {"Compact", "Ctrl+3", "view-list-bullet", "▤"},
                             {"New tab", "Ctrl+T", "tab-new", "+"},
                             {"New folder", "Ctrl+Shift+N", "folder-new", "⊕"},
                             {"Split view", "F3", "view-dual", "◫"},
                             {"Hidden files", "Ctrl+H", "view-reveal", "◉"},
                             {"Terminal", "F4", "utilities-terminal", ">_"},
                             {"Undo", "Ctrl+Z", "edit-undo", "↶"},
                             {"Redo", "Ctrl+Shift+Z", "edit-redo", "↷"},
                             {"New window", "Ctrl+N", "window-new", "▣"},
                             {"Menu", "menu.application", "open-menu", "≡"},
                             {"Zoom in", "Ctrl+=", "zoom-in", "+"},
                             {"Zoom out", "Ctrl+-", "zoom-out", "−"},
                             {"Normal size", "Ctrl+0", "zoom-original", "↺"},
                             {"Trash", "menu.4.trash", "user-trash", ""}};
static Value toolbarButton(Value id, Value tab, Value caps, int size) {
  Value prefix = zx_import("./toolbar", "actionTool");
  if (zx_truth(zx_method(id, "startsWith", prefix)))
    return actionButton(zx_method(id, "slice", zx_length(prefix)), size);
  int themed = zx_truth(zx_get(caps, "icons"));
  Value mode = zx_get(tab, "viewMode");
  if (eq(id, "View switcher")) {
    int icons = eq(mode, "icons"), list = eq(mode, "list");
    Value picture = themed ? theme(icons  ? "view-grid"
                                   : list ? "view-list"
                                          : "view-list-bullet",
                                   size - 4)
                           : zx(icons  ? "⊞"
                                : list ? "☰"
                                       : "▤");
    return zx_call(zx_import("./menus.c", "viewSwitcherMenu"), picture);
  }
  const Tool *tool = 0;
  for (int i = 0; i < sizeof(tools) / sizeof(tools[0]); i++)
    if (eq(id, tools[i].id)) {
      tool = &tools[i];
      break;
    }
  if (!tool)
    return zx_null();
  Value props = zx_props("onClick", zx_bind(activateTool, id)), label = id;
  const char *style = "explorer-tool extra";
  int disabled = 0;
  if (eq(id, "Back") || eq(id, "Forward")) {
    Value side = zx_method(id, "toLowerCase");
    disabled = !zx_length(zx_get(tab, side));
    style = "explorer-tool";
    zx_set(props, "onContextMenu", zx_bind(history, side));
  } else if (eq(id, "Up")) {
    disabled = eq(zx_get(tab, "cwd"), "/");
    style = "explorer-tool up";
  } else if (eq(id, "Home"))
    style = "explorer-tool home";
  else if (eq(id, "Search"))
    style = "explorer-tool search";
  else if (eq(id, "Icons") || eq(id, "Detailed list") || eq(id, "Compact")) {
    int active = eq(mode, eq(id, "Icons")           ? "icons"
                          : eq(id, "Detailed list") ? "list"
                                                    : "compact");
    style = active ? "explorer-tool mode active" : "explorer-tool mode";
    zx_set(props, "aria-pressed", zx_bool(active));
  } else if (eq(id, "New folder"))
    disabled = zx_truth(zx_call(store("isTrash")));
  else if (eq(id, "Split view") || eq(id, "Hidden files")) {
    int hidden = eq(id, "Hidden files");
    disabled = hidden && zx_truth(zx_get(tab, "searching"));
    zx_set(props, "aria-pressed",
           hidden ? zx_get(tab, "showHidden") : read(nav("split")));
  } else if (eq(id, "Terminal"))
    disabled = !zx_truth(zx_get(caps, "terminal"));
  else if (eq(id, "Undo") || eq(id, "Redo")) {
    Value action = eq(id, "Undo") ? state("undoLabel") : state("redoLabel");
    disabled =
        !zx_truth(action) || flag("busy") || flag("serverHistoryPending");
    if (zx_truth(action))
      label = action;
  } else if (eq(id, "New window"))
    disabled = !zx_truth(zx_call(store("canOpenWindow"), zx_get(tab, "cwd")));
  else if (eq(id, "Menu")) {
    style = "explorer-tool";
    zx_set(props, "aria-haspopup", "menu");
    zx_set(
        props, "aria-expanded",
        zx_bool(zxv_equal(state("menuIndex"),
                          zx_import("./application-menu", "applicationMenu"))));
    zx_set(props, "id", "explorer-menu-button");
  } else if (eq(id, "Zoom in"))
    disabled = number(tab, "zoom") == zx_length(store("ZOOM_LEVELS")) - 1;
  else if (eq(id, "Zoom out"))
    disabled = number(tab, "zoom") == 0;
  else if (eq(id, "Trash"))
    disabled = !available("hasTrash");
  zx_set(props, "aria-label", label);
  zx_set(props, "title",
         shortcut(eq(id, "Up") ? zx("Parent folder") : label, tool->binding));
  zx_set(props, "disabled", zx_bool(disabled));
  zx_set(props, "className", style);
  Value content;
  if (themed)
    content = theme(tool->icon, size);
  else if (eq(id, "Home") || eq(id, "Trash"))
    content = builtin(id, size);
  else if (eq(id, "Search"))
    content =
        zx_element("span", zx_props("className", "explorer-search-symbol"),
                   zx_list(tool->glyph));
  else
    content = zx(tool->glyph);
  return zx_element("button", props, zx_list(content));
}
// Reveal a new location once, leaving manual scrolling alone between resizes.
static Value shownPath;
static double shownWidth;
static Value tickNavigation(double time) {
  Value changed = zx_call(location("tickLocation"), time);
  Value bar = eq(state("locationBar"), "buttons") && !flag("editingLocation")
                  ? zxv_bounds(zx("explorer-crumbs"))
                  : zx_null();
  if (!zx_truth(bar) || number(bar, "width") <= 0) {
    shownWidth = 0;
    return changed;
  }
  Value cwd = zx_get(current(), "cwd");
  if (shownWidth == number(bar, "width") && zxv_equal(shownPath, cwd))
    return changed;
  shownPath = cwd;
  shownWidth = number(bar, "width");
  return zx_bool(zx_truth(zx_call(zx_import("ziran/scroll/index", "scrollTo"),
                                  "explorer-crumbs", 10000000, zx_null())) ||
                 zx_truth(changed));
}
Value releasePlace(int button, Value path) {
  if (button == 0) {
    zx_call(zx_import("./devices", "enterLocation"), path);
    zx_call(nav("focusFiles"));
  } else if (button == 1)
    zx_call(zx_import("./devices", "enterLocation"), path,
            zx_truth(read(nav("middleWindow"))) ? "window" : "tab");
  return zx_bool(1);
}
static Value press(void) { return zx_bool(1); }
static Value release(Value target, Value event) {
  return releasePlace(number(event, "button"), target);
}
static void navigate(Value target) {
  zx_call(store("navigateTracked"), target);
}
static Value crumbs(Value cwd) {
  Value parts = zx_array(), paths = zx_call(store("breadcrumbPaths"), cwd);
  if (!zx_length(paths))
    return zx_list(zx_element("span", zx_object(),
                              zx_list(zx_call(store("virtualName"), cwd))));
  for (int i = 0; i < zx_length(paths); i++) {
    Value target = zx_get(paths, i),
          name = zx_call(store("virtualName"), target);
    if (!zx_truth(name))
      name = eq(target, "/")
                 ? target
                 : zx_call(zx_import("./model", "baseName"), target);
    Value props = zx_props("className", "explorer-crumb", "id",
                           zx_join("explorer-crumb-", zx_text(i)), "title",
                           target, "pointerMiddle", zx_bool(1), "onPointerDown",
                           press, "onPointerUp", zx_bind(release, target),
                           "onClick", zx_bind(navigate, target));
    push(parts, zx_element("button", props, zx_list(name)));
  }
  return parts;
}
static Value configure(void) {
  zx_call(pref("openToolbar"));
  return zx_bool(1);
}
static void blur(void) {
  zx_call(location("clearLocation"));
  zx_set(store("editingLocation"), "value", zx_bool(0));
}
#define gtk(name) zx_import("ziran/gtk3/view.c", name)
static Value completionOpen(void) {
  return zx_bool(flag("editingLocation") &&
                 zx_length(read(location("suggestions"))) > 0);
}
static Value completionWidth(void) {
  Value box = zxv_bounds(zx("explorer-address"));
  return zx_truth(box) ? zx_get(box, "width") : zx(320);
}
static Value acceptSuggestion(Value path, Value event) {
  zx_call(location("acceptLocation"), path);
  return zx_bool(1);
}
static Value completionList(void) {
  Value list = read(location("suggestions")), rows = zx_array();
  int count = zx_length(list),
      selected = zx_number(read(location("highlighted")));
  // Center the current option while keeping the first and last pages full.
  Value range = zx_call(gtk("gtk_adjustment_new"), selected - 3, 0,
                        count < 7 ? 7 : count, 1, 7, 7);
  int start = zx_number(zx_call(gtk("gtk_adjustment_get_value"), range));
  for (int i = start; i < count && i < start + 7; i++) {
    Value path = zx_get(list, i),
          widget = zx_call(gtk("gtk_button_new_with_label"), path);
    zx_call(gtk("gtk_widget_show"), widget);
    Value row = zx_call(gtk("gtk3_render_widget"), widget),
          props = zx_get(row, "props");
    zx_set(props, "style", "");
    zx_set(props, "id", zx_join("explorer-option-", zx_text(i)));
    zx_set(props, "role", "option");
    zx_set(props, "aria-selected", zx_bool(i == selected));
    zx_set(props, "className",
           i == selected ? "explorer-suggestion active"
                         : "explorer-suggestion");
    zx_set(props, "onPointerDown", zx_bind(acceptSuggestion, path));
    push(rows, row);
  }
  Value content = zx_element("div",
                             zx_props("className", "explorer-suggestions",
                                      "role", "listbox", "aria-label",
                                      "Locations", "id", "explorer-options"),
                             rows);
  return zx_call(zx_import("ziran/ui/popover", "Popover"),
                 zx_props("id", "explorer-completions", "anchor",
                          "explorer-address", "persistent", zx_bool(1), "open",
                          completionOpen, "width", completionWidth, "className",
                          "explorer-menu", "children", zx_list(content)));
}
Value ToolBar(void) {
  Value tab = current(), cwd = zx_get(tab, "cwd"), caps = capabilities(),
        order = read(zx_import("./toolbar", "toolbar"));
  int small = zx_truth(read(pref("smallToolbar"))),
      editing = flag("editingLocation");
  Value before = zx_array(), after = zx_array(), side = before;
  for (int i = 0; i < zx_length(order); i++) {
    Value tool = zx_get(order, i), id = zx_get(tool, "id");
    if (eq(id, "Location"))
      side = after;
    else if (zx_truth(zx_get(tool, "visible"))) {
      Value button = toolbarButton(id, tab, caps, small ? 16 : 22);
      if (zx_truth(button))
        push(side, button);
    }
  }
  Value bar = state("locationBar");
  Value paths = zx_element("div",
                           zx_props("id", "explorer-crumbs", "className",
                                    "explorer-location", "when",
                                    zx_bool(eq(bar, "buttons") && !editing)),
                           crumbs(cwd));
  Value icon =
      zx_truth(zx_get(caps, "icons"))
          ? zx_call(zx_import("./sidebar-icon", "themePicture"),
                    zx_call(zx_import("./artwork", "locationIcon")), 16)
          : zx_element("span",
                       zx_props("className", "explorer-folder-small",
                                "aria-hidden", "true"),
                       zx_array());
  Value address = zx_element(
      "span", zx_props("className", "explorer-address-text"), zx_list(cwd));
  Value flat =
      zx_element("button",
                 zx_props("className", "explorer-location-flat", "when",
                          zx_bool(eq(bar, "entry") && !editing), "title",
                          shortcut("Edit location", "Ctrl+L"), "onClick",
                          store("editLocation")),
                 zx_list(icon, address));
  Value input = zx_element(
      "input",
      zx_props("id", "explorer-address", "aria-label", "Location", "className",
               "explorer-address", "when", zx_bool(editing), "value",
               state("locationText"), "onInput", location("updateLocation"),
               "onBlur", blur, "onKeyDown", location("locationKey")),
      zx_array());
  Value entry = zx_get(input, "props");
  zx_set(entry, "aria-autocomplete", "list");
  zx_set(entry, "aria-controls", "explorer-options");
  zx_set(entry, "aria-expanded", completionOpen());
  int selected = zx_number(read(location("highlighted")));
  if (editing && selected >= 0 &&
      selected < zx_length(read(location("suggestions"))))
    zx_set(entry, "aria-activedescendant",
           zx_join("explorer-option-", zx_text(selected)));
  Value props = zx_props("className",
                         small ? "explorer-toolbar small" : "explorer-toolbar",
                         "role", "toolbar", "aria-label", "Navigation", "when",
                         zx_bool(!eq(bar, "hidden") || editing), "onFrame",
                         tickNavigation, "onContextMenu", configure);
  return zx_element(
      "div", props,
      zx_list(before, paths, flat, input, completionList(), after));
}
