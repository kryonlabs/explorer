// The provider fixture records these same elements and invokes their bound
// handlers.
#ifndef prefNode
#define prefNode(tag, props, children) zx_element(tag, props, children)
#define surface(name, props) zx_call(zx_import("ziran/ui/surfaces.c", name), props)
#endif
#define gtk(name) zx_import("ziran/gtk3/view.c", name)
#define external(key) read(host(key))
#define show(key, visible) write(host(key), zx_bool(visible))
static void closePreferences(void) {
  show("toolbarEditing", 0);
  show("managing", 0);
  show("editingShortcuts", 0);
  show("preferencesOpen", 0);
  zx_call(host("focusFiles"));
}
void openPreferences(void) {
  write(host("category"), "Windows");
  show("toolbarEditing", 0);
  show("managing", 0);
  show("preferencesOpen", 1);
}
void openShortcuts(void) {
  openPreferences();
  zx_call(host("beginShortcuts"));
}
void openToolbar(void) {
  show("managing", 0);
  zx_call(host("editToolbar"), get("symbolicToolbar"));
  show("preferencesOpen", 1);
}
void openActions(void) {
  show("toolbarEditing", 0);
  zx_call(host("manage"));
  show("preferencesOpen", 1);
}
static void saveIcons(Value value) {
  put("symbolicToolbar", value);
  save();
}
static void toggle(Value key) {
  put(key, zx_bool(!flag(key)));
  if (eq(key, "foldersFirst") || eq(key, "sensitive") || eq(key, "expandable"))
    reorder();
  if (eq(key, "remember") && !flag(key))
    remember("defaults", snapshot(tabNow()));
  save();
}
void toggleExpandable(void) { toggle(zx("expandable")); }
void toggleHighlights(void) { toggle(zx("highlights")); }
static void toggleService(Value key) {
  zx_call(host(key));
  save();
}
static void setPattern(Value text) {
  put("customDate", zx_method(text, "slice", 0, 128));
  save();
}
static void useCurrent(void) {
  remember("defaults", snapshot(tabNow()));
  put("defaultView", "last");
  save();
}
static void clearAll(void) {
  remember("folders", zx_array());
  save();
  Value tab = tabNow();
  if (!zx_truth(zx_get(tab, "searching")))
    restore(tab, 0);
}
static void cycle(Value data) {
  Value key = zx_get(data, "key"), values = zx_get(data, "values"),
        value = get(key);
  int index = zx_truth(zx_get(data, "indexed")) ? zx_number(value)
                                                : indexOf(values, value);
  int next = (index + 1) % zx_length(values);
  Value choice =
      zx_truth(zx_get(data, "indexed")) ? zx(next) : zx_get(values, next);
  if (eq(key, "undoLimit"))
    zx_call(host("setUndoLimit"), choice);
  else
    put(key, choice);
  if (eq(key, "defaultView") && !flag("remember"))
    remember("defaults", snapshot(tabNow()));
  save();
}
static Value cycleAction(Value key, Value values, int indexed) {
  return zx_bind(cycle, zx_props("key", key, "values", values, "indexed",
                                 zx_bool(indexed)));
}
static Value button(Value label, Value action) {
  return prefNode("button", zx_props("onClick", action), zx_list(label));
}
static Value check(Value label, Value active, Value action, int visible,
                   int disabled) {
  Value widget = zx_call(gtk("gtk_toggle_button_new_with_label"), label);
  zx_call(gtk("gtk_toggle_button_set_active"), widget, active);
  Value pressed = zx_call(gtk("gtk_toggle_button_get_active"), widget);
  return prefNode("button",
                  zx_props("aria-pressed", pressed, "onClick", action, "when",
                           zx_bool(visible), "disabled", zx_bool(disabled)),
                  zx_list(zx_truth(pressed) ? "✓ " : "",
                          zx_call(gtk("gtk_button_get_label"), widget)));
}
#define option(key, label)                                                     \
  check(zx(label), get(key), zx_bind(toggle, key), 1, 0)
#define conditional(key, label, visible, disabled)                             \
  check(zx(label), get(key), zx_bind(toggle, key), visible, disabled)
#define service(key, label, fn)                                                \
  check(zx(label), get(key), zx_bind(toggleService, fn), 1, 0)
static Value choiceButton(Value key, Value label, Value values, Value suffix,
                          int disabled) {
  return prefNode("button",
                  zx_props("disabled", zx_bool(disabled), "onClick",
                           cycleAction(key, values, 0)),
                  zx_list(label, get(key), suffix));
}
static Value indexedChoice(Value key, Value label, Value options, Value title) {
  return prefNode(
      "button",
      zx_props("title", title, "onClick", cycleAction(key, options, 1)),
      zx_list(label, zx_get(options, get(key))));
}
static Value windowsPage(Value caps) {
  return zx_list(
      service("reopen", "Reopen folder tabs and split panes", "toggleSession"),
      check(zx("Use File Manager title bar"), external("clientFrame"),
            host("toggleFrame"), zx_truth(external("canFrame")), 0),
      check(zx("Remember window size"), external("rememberSize"),
            host("toggleSize"), 1, 0),
      option("fullTitle", "Show full local path in the window title"),
      option("titleSuffix", "Include File Manager in the window title"),
      option("alwaysTabs", "Always show the tab bar"),
      option("startSplit", "Open new windows in split view"),
      option("stackPanes", "Stack split panes vertically"),
      option("fullTabPaths", "Show full paths in folder tabs"),
      conditional("preferTabs", "Open new launches in tabs",
                  zx_truth(zx_get(caps, "windowGroup")), 0),
      option("confirmClose",
             "Confirm before closing a window with multiple tabs"));
}
static void setMode(Value mode) { zx_call(host("setViewMode"), mode); }
static void zoom(Value delta) { zx_call(host("changeZoom"), delta); }
static Value group(Value children) {
  return prefNode("div", zx_props("className", "explorer-dialog-actions"),
                  children);
}
static Value viewsPage(Value tab) {
  Value modes = viewChoices(),
        names = zx_list("Last active view", "Icons", "Details", "Compact"),
        buttons = zx_array();
  for (int i = 1; i < 4; i++) {
    Value mode = zx_get(modes, i);
    push(buttons,
         prefNode("button",
                  zx_props("aria-pressed",
                           zx_bool(zxv_equal(mode, zx_get(tab, "viewMode"))),
                           "onClick", zx_bind(setMode, mode)),
                  zx_list(zx_get(names, i))));
  }
  int level = zx_number(zx_get(tab, "zoom"));
  Value zoomButtons = zx_list(
      prefNode("button",
               zx_props("aria-label", "Zoom out", "disabled",
                        zx_bool(level == 0), "onClick", zx_bind(zoom, -1)),
               zx_list("−")),
      button(zx("Reset zoom"), zx_bind(zoom, 0)),
      prefNode("button",
               zx_props("aria-label", "Zoom in", "disabled",
                        zx_bool(level == zx_number(host("zoomCount")) - 1),
                        "onClick", zx_bind(zoom, 1)),
               zx_list("+")));
  Value preferred = get("defaultView"),
        label = eq(preferred, "last") && flag("remember")
                    ? zx("Saved default for new folders")
                    : zx_get(names, indexOf(modes, preferred));
  return zx_list(
      group(buttons), group(zoomButtons),
      check(zx("Show hidden files"), zx_get(tab, "showHidden"),
            host("toggleHidden"), 1, zx_truth(zx_get(tab, "searching"))),
      option("foldersFirst", "Sort folders before files"),
      option("sensitive", "Sort names case-sensitively"),
      option("remember", "Remember view settings for each folder"),
      prefNode("button",
               zx_props("onClick", cycleAction(zx("defaultView"), modes, 0)),
               zx_list("Default view · ", label)),
      prefNode("button",
               zx_props("disabled", zx_bool(!flag("remember")), "onClick",
                        useCurrent),
               zx_list("Use this view for new folders")),
      button(zx("Clear saved folder views"), zx(clearAll)));
}
// The main buttons cycle the original quick presets. The adjacent controls
// allow finer choices without changing a user's existing preset sequence.
static void adjustSetting(Value data) {
  put(zx_get(data, "key"), zx_get(data, "value"));
  save();
}
static Value adjustmentButton(Value key, Value label, Value target, int off) {
  return prefNode(
      "button",
      zx_props("disabled", zx_bool(off || zxv_equal(get(key), target)),
               "onClick",
               zx_bind(adjustSetting, zx_props("key", key, "value", target))),
      zx_list(label));
}
static Value limitLabel(Value limit) {
  double mib = zx_number(limit);
  if (mib == UNLIMITED_MIB)
    return zx("Unlimited");
  if (mib < 1)
    return zx_join(zx_text(zx(mib * 1024)), " KiB");
  if (mib >= 1024)
    return zx_join(zx_text(zx(mib / 1024)), " GiB");
  return zx_join(zx_text(limit), " MiB");
}
static Value limitControls(int off) {
  Value key = zx("thumbnailLimit"), limits = thumbnailLimits();
  int i = indexOf(limits, get(key)), last = zx_length(limits) - 1;
  return group(
      zx_list(adjustmentButton(key, zx("Smaller limit"),
                               zx_get(limits, i > 0 ? i - 1 : 0), off),
              adjustmentButton(key, zx("Larger limit"),
                               zx_get(limits, i < last ? i + 1 : last), off)));
}
static Value displayPage(Value caps) {
  int date = zx_number(get("date")), custom = date == 3 || date == 8,
      off = !flag("thumbnails");
  return zx_list(
      indexedChoice(zx("date"), zx("Date format · "), host("dateStyles"),
                    zxv_undefined()),
      prefNode("input",
               zx_props("when", zx_bool(custom), "aria-label",
                        "Custom date format", "value", get("customDate"),
                        "placeholder", "%Y-%m-%d %H:%M:%S", "onInput",
                        setPattern),
               zx_array()),
      prefNode(
          "p",
          zx_props("when", zx_bool(custom), "className", "explorer-modal-line"),
          zx_list(
              "%Y year · %m month · %d day · %H hour · %M minute · %S second")),
      conditional("symbolicSidebar", "Use symbolic icons in the sidebar", 1,
                  !zx_truth(zx_get(caps, "icons"))),
      option("beside", "Show text beside icons"),
      option("expandable", "Expandable folders in Details view"),
      option("folderCounts", "Show folder item counts in Details"),
      option("serverFolderCounts", "Count folder items on mounted servers"),
      option("launcherNames", "Show application names for desktop launchers"),
      choiceButton(zx("placeSize"), zx("Places icons · "), sidebarSizes(),
                   zx(" px"), 0),
      choiceButton(zx("treeSize"), zx("Folder tree icons · "), sidebarSizes(),
                   zx(" px"), 0),
      option("treeLines", "Show folder tree lines"),
      choiceButton(zx("compactChars"), zx("Compact labels · "),
                   zx_list(12, 20, 32, 48), zx(" characters"), 0),
      check(zx("Embed preview in the sidebar"), external("embeddedPreview"),
            host("togglePlacement"), 1, 0),
      option("thumbnails", "Show image thumbnails"),
      conditional("serverThumbnails", "Fetch thumbnails from mounted servers",
                  1, off),
      prefNode(
          "button",
          zx_props("disabled", zx_bool(off), "onClick",
                   cycleAction(zx("thumbnailLimit"), zx_list(1, 4, 16, 32), 0)),
          zx_list("Maximum thumbnail file size · ",
                  limitLabel(get("thumbnailLimit")))),
      limitControls(off),
      conditional("frameThumbnails", "Draw frames around thumbnails", 1, off),
      option("emblems", "Show emblems"),
      option("shortcutEmblems", "Show emblems in Places and bookmarks"),
      option("treeEmblems", "Show emblems in the folder tree"),
      option("highlights", "Show file highlighting"),
      option("binary", "Show sizes in binary units (KiB, MiB)"));
}
static Value behaviorPage(void) {
  Value delay =
      flag("hover") ? zx_join(zx_text(get("hover")), " ms") : zx("Off");
  double ms = zx_number(get("hover"));
  // Snap older values like 250 ms to the next grid point in either direction.
  Value less = zx(fmax(0, (ceil(ms / HOVER_STEP) - 1) * HOVER_STEP));
  Value more = zx(fmin(HOVER_MAX, (floor(ms / HOVER_STEP) + 1) * HOVER_STEP));
  return zx_list(
      option("singleClick", "Open items with a single click"),
      prefNode(
          "button",
          zx_props("when", get("singleClick"), "onClick",
                   cycleAction(zx("hover"), zx_list(0, 250, 500, 1000), 0)),
          zx_list("Select on hover · ", delay)),
      prefNode(
          "div",
          zx_props("when", get("singleClick"), "className",
                   "explorer-dialog-actions"),
          zx_list(adjustmentButton(zx("hover"), zx("Shorter delay"), less, 0),
                  adjustmentButton(zx("hover"), zx("Longer delay"), more, 0))),
      option("middleClose", "Close tabs with middle-click"),
      option("focusOpenedTabs", "Switch to newly opened folder tabs"),
      option("middleWindow", "Middle-click opens folders in new windows"),
      option("wheelZoomEnabled", "Zoom with Ctrl and the scroll wheel"),
      option("wheelHistory", "Navigate with horizontal scrolling"));
}
static Value advancedPage(Value caps) {
  int network = zx_truth(zx_get(caps, "network"));
  Value items = zx_list(
      option("askScripts", "Ask to run executable shell scripts when opened"),
      option("recursive", "Search local subfolders"),
      conditional("recursiveServer", "Search server subfolders", network, 0),
      indexedChoice(zx("intermediateMode"), zx("Use intermediate files · "),
                    host("intermediateModes"),
                    zx("Direct copies can be visible before completion. "
                       "Replacements always use intermediate files.")),
      option("verifyCopies", "Verify local copies before saving"),
      conditional("verifyServerCopies", "Verify copies to and from servers",
                  network, 0),
      option("includePermissionContents",
             "Include contents by default when changing folder permissions"),
      option("showDelete", "Show Delete permanently in file menus"),
      option("confirmTrash", "Confirm before moving items to Trash"),
      choiceButton(zx("undoLimit"), zx("Undo history · "),
                   zx_list(16, 32, 64, 128), zx(" operations"), 0),
      choiceButton(zx("templatePageSize"), zx("Templates per page · "),
                   zx_list(20, 50, 100, 200), zx(""), 0),
      check(zx("Explain the Templates folder when opening it"),
            external("explainTemplates"), host("toggleTemplateHelp"), 1, 0),
      option("changeWindowIcon", "Use the folder icon for the window"),
      option("smallToolbar", "Use small toolbar icons"),
      indexedChoice(zx("copyMode"), zx("Parallel copies · "), host("copyModes"),
                    zxv_undefined()));
  if (zx_truth(zx_get(caps, "devices"))) {
    push(items, service("automount",
                        "Automatically mount newly connected removable drives",
                        "toggleAutomount"));
    push(items,
         service("volumeManager", "Manage new devices and media with Xfce",
                 "toggleVolumeManager"));
    push(items, button(zx("Configure removable drives and media…"),
                       host("configureVolumeManager")));
  }
  push(items, button(zx("Configure keyboard shortcuts…"), zx(openShortcuts)));
  push(items, button(zx("Configure toolbar…"), zx(openToolbar)));
  push(items, button(zx("Configure custom actions…"), zx(openActions)));
  return items;
}
static void choosePage(Value name) { write(host("category"), name); }
static Value page(Value name, Value children) {
  return prefNode("div",
                  zx_props("className", "explorer-pref-page", "when",
                           zx_bool(zxv_equal(external("category"), name)),
                           "aria-label", name),
                  children);
}
static Value opened(void) { return external("preferencesOpen"); }
static Value title(void) { return zx("Preferences"); }
static double width(void) { return 510; }
Value Preferences(void) {
  if (zx_truth(external("editingShortcuts")))
    return zx_call(host("ShortcutEditor"), zx_props("close", closePreferences));
  if (zx_truth(external("toolbarEditing")))
    return zx_call(host("ToolbarEditor"),
                   zx_props("close", closePreferences, "saveIcons", saveIcons));
  if (zx_truth(external("managing")))
    return zx_call(host("ActionManager"), zx_props("close", closePreferences));
  Value caps = zx_call(host("desktopCapabilities")),
        names = zx_list("Windows", "Views", "Display", "Behavior", "Advanced"),
        tabs = zx_array();
  for (int i = 0; i < zx_length(names); i++) {
    Value name = zx_get(names, i);
    push(tabs, prefNode("button",
                        zx_props("aria-pressed",
                                 zx_bool(zxv_equal(external("category"), name)),
                                 "onClick", zx_bind(choosePage, name)),
                        zx_list(name)));
  }
  Value heading = prefNode("h2", zx_props("className", "explorer-modal-title"),
                           zx_list("Preferences"));
  Value navigation =
      prefNode("div",
               zx_props("className", "explorer-pref-tabs", "role", "group",
                        "aria-label", "Preference categories"),
               tabs);
  Value pages =
      zx_list(heading, navigation, page(zx_get(names, 0), windowsPage(caps)),
              page(zx_get(names, 1), viewsPage(tabNow())),
              page(zx_get(names, 2), displayPage(caps)),
              page(zx_get(names, 3), behaviorPage()),
              page(zx_get(names, 4), advancedPage(caps)));
  Value body = surface("ui_dialog_body", zx_props("children", pages));
  Value actions = surface(
      "ui_dialog_actions",
      zx_props("children", zx_list(button(zx("Close"), zx(closePreferences)))));
  return surface("ui_dialog",
                 zx_props("id", "explorer-preferences", "open", opened, "label",
                          title, "width", width, "scrollable", zx_bool(1),
                          "onCancel", closePreferences, "children",
                          zx_list(body, actions)));
}
