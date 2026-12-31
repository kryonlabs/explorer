#include "controller.h"

// These signals are available before the first frame. Bind the store and
// editors only when startup loads preferences, after their own initialization.
static Value signals;
Value preferenceState(void) {
  if (zx_truth(signals))
    return signals;
  signals = object();
  set(signals, "compactChars", zx_signal(num(20)));
  set(signals, "smallToolbar", zx_signal(zx_bool(0)));
  set(signals, "symbolicToolbar", zx_signal(zx_bool(0)));
  set(signals, "symbolicSidebar", zx_signal(zx_bool(0)));
  set(signals, "showDelete", zx_signal(zx_bool(1)));
  set(signals, "launcherNames", zx_signal(zx_bool(1)));
  set(signals, "folderCounts", zx_signal(zx_bool(0)));
  set(signals, "serverFolderCounts", zx_signal(zx_bool(0)));
  set(signals, "frameThumbnails", zx_signal(zx_bool(0)));
  set(signals, "treeEmblems", zx_signal(zx_bool(1)));
  set(signals, "treeLines", zx_signal(zx_bool(0)));
  set(signals, "placeSize", zx_signal(num(24)));
  set(signals, "treeSize", zx_signal(num(16)));
  set(signals, "stackPanes", zx_signal(zx_bool(0)));
  set(signals, "fullTabPaths", zx_signal(zx_bool(0)));
  set(signals, "middleClose", zx_signal(zx_bool(1)));
  set(signals, "wheelZoomEnabled", zx_signal(zx_bool(1)));
  set(signals, "wheelHistory", zx_signal(zx_bool(0)));
  set(signals, "confirmClose", zx_signal(zx_bool(0)));
  set(signals, "alwaysTabs", zx_signal(zx_bool(0)));
  set(signals, "startSplit", zx_signal(zx_bool(0)));
  set(signals, "preferTabs", zx_signal(zx_bool(0)));
  set(signals, "fullTitle", zx_signal(zx_bool(0)));
  set(signals, "titleSuffix", zx_signal(zx_bool(1)));
  set(signals, "preferencesOpen", zx_signal(zx_bool(0)));
  set(signals, "statusbarVisible", zx_signal(zx_bool(1)));
  set(signals, "singleClick", zx_signal(zx_bool(0)));
  set(signals, "beside", zx_signal(zx_bool(0)));
  set(signals, "hoverDelay", zx_signal(num(0)));
  set(signals, "remember", zx_signal(zx_bool(1)));
  set(signals, "defaultView", zx_signal(str("last")));
  set(signals, "category", zx_signal(str("Windows")));
  return signals;
}
Value preferenceValue(Value key) { return get(preferenceState(), key); }
static Value readSetting(Value key, Value initial) {
  return zxv_read_data(str("explorer"), key, initial);
}
static void writeSetting(Value key, Value text) {
  zxv_write_data(str("explorer"), key, text);
}

void initializePreferences(void) {
  Value local = preferenceState();
  Value store = call(zx_import("./store-core.c", "initializeStore"));
  Value geometry = call(zx_import("./geometry.c", "geometryState"));
  Value settings = object();
  set(settings, "binary", zx_import("./model", "binarySizes"));
  set(settings, "sensitive", zx_import("./model", "caseSensitive"));
  set(settings, "date", zx_import("./model", "dateFormat"));
  set(settings, "customDate", zx_import("./model", "customDate"));
  set(settings, "serverThumbnails", zx_import("./model", "serverThumbnails"));
  set(settings, "thumbnails", zx_import("./model", "thumbnails"));
  set(settings, "thumbnailLimit", zx_import("./model", "thumbnailLimit"));
  set(settings, "shortcutEmblems",
      call(zx_import("./marks-controller.c", "markValue"), "shortcutEmblems"));
  set(settings, "emblems", zx_import("./model", "showEmblems"));
  set(settings, "highlights", zx_import("./model", "showHighlights"));
  set(settings, "reopen", call(zx_import("./session.c", "reopenSignal")));
  set(settings, "stackPanes", get(local, "stackPanes"));
  set(settings, "fullTabPaths", get(local, "fullTabPaths"));
  set(settings, "middleClose", get(local, "middleClose"));
  set(settings, "focusOpenedTabs", get(store, "focusOpenedTabs"));
  set(settings, "middleWindow",
      zx_import("./navigation-state", "middleWindow"));
  set(settings, "wheelZoomEnabled", get(local, "wheelZoomEnabled"));
  set(settings, "wheelHistory", get(local, "wheelHistory"));
  set(settings, "alwaysTabs", get(local, "alwaysTabs"));
  set(settings, "startSplit", get(local, "startSplit"));
  set(settings, "preferTabs", get(local, "preferTabs"));
  set(settings, "fullTitle", get(local, "fullTitle"));
  set(settings, "titleSuffix", get(local, "titleSuffix"));
  set(settings, "askScripts", get(store, "askScripts"));
  set(settings, "copyMode", zx_import("./copy-policy", "copyMode"));
  set(settings, "intermediateMode",
      zx_import("./copy-policy", "intermediateMode"));
  set(settings, "verifyCopies", get(store, "verifyCopies"));
  set(settings, "includePermissionContents",
      get(store, "includePermissionContents"));
  set(settings, "verifyServerCopies", get(store, "verifyServerCopies"));
  set(settings, "confirmClose", get(local, "confirmClose"));
  set(settings, "undoLimit", get(store, "undoLimit"));
  set(settings, "templatePageSize", get(store, "templatePageSize"));
  set(settings, "compactChars", get(local, "compactChars"));
  set(settings, "changeWindowIcon",
      call(zx_import("./artwork.c", "artworkValue"), "changeWindowIcon"));
  set(settings, "smallToolbar", get(local, "smallToolbar"));
  set(settings, "symbolicToolbar", get(local, "symbolicToolbar"));
  set(settings, "symbolicSidebar", get(local, "symbolicSidebar"));
  set(settings, "showDelete", get(local, "showDelete"));
  set(settings, "folderCounts", get(local, "folderCounts"));
  set(settings, "serverFolderCounts", get(local, "serverFolderCounts"));
  set(settings, "launcherNames", get(local, "launcherNames"));
  set(settings, "frameThumbnails", get(local, "frameThumbnails"));
  set(settings, "treeEmblems", get(local, "treeEmblems"));
  set(settings, "treeLines", get(local, "treeLines"));
  set(settings, "placeSize", get(local, "placeSize"));
  set(settings, "treeSize", get(local, "treeSize"));
  set(settings, "confirmTrash", get(store, "confirmTrash"));
  set(settings, "recursive", get(store, "includeSubfolders"));
  set(settings, "recursiveServer", get(store, "includeServerSubfolders"));
  set(settings, "matchCase", get(store, "matchCase"));
  set(settings, "matchAccents", get(store, "matchAccents"));
  set(settings, "singleClick", get(local, "singleClick"));
  set(settings, "beside", get(local, "beside"));
  set(settings, "expandable", get(store, "expandable"));
  set(settings, "hover", get(local, "hoverDelay"));
  set(settings, "foldersFirst", zx_import("./model", "foldersFirst"));
  set(settings, "remember", get(local, "remember"));
  set(settings, "defaultView", get(local, "defaultView"));
  set(settings, "sidebar", get(store, "sidebarVisible"));
  set(settings, "menubar", get(store, "menubarVisible"));
  set(settings, "statusbar", get(local, "statusbarVisible"));
  set(settings, "statusFields", get(store, "statusFields"));
  set(settings, "places", zx_import("./places", "visiblePlaces"));
  set(settings, "automount", zx_import("./devices-state", "automount"));
  set(settings, "volumeManager", zx_import("./devices-state", "volumeManager"));
  set(settings, "locationBar", get(store, "locationBar"));
  set(settings, "tree", zx_import("./navigation-state", "treeVisible"));

  Value bindings = props("settings", settings);
  set(bindings, "hiddenDevices", zx_import("./devices-state", "hiddenDevices"));
  set(bindings, "category", get(local, "category"));
  set(bindings, "preferencesOpen", get(local, "preferencesOpen"));
  set(bindings, "splitRatio", zx_import("./navigation-state", "splitRatio"));
  set(bindings, "clientFrame", get(geometry, "clientFrame"));
  set(bindings, "canFrame", get(geometry, "canFrame"));
  set(bindings, "rememberSize", get(geometry, "rememberSize"));
  set(bindings, "embeddedPreview",
      call(zx_import("./preview-pane.c", "embeddedPreview")));
  set(bindings, "explainTemplates", get(store, "explainTemplates"));
  set(bindings, "editingShortcuts",
      call(zx_import("./shortcut-editor.c", "editingSignal")));
  set(bindings, "toolbarEditing",
      call(zx_import("./toolbar-editor.c", "toolbarEditing")));
  set(bindings, "managing",
      call(zx_import("./actions-ui.c", "managingSignal")));
  set(bindings, "copyModes", zx_import("./copy-policy", "copyModes"));
  set(bindings, "intermediateModes",
      zx_import("./copy-policy", "intermediateModes"));
  set(bindings, "dateStyles", zx_import("./model", "dateStyles"));
  set(bindings, "zoomDefaults", get(store, "DEFAULT_ZOOM"));
  set(bindings, "zoomCount", num(zx_length(get(store, "ZOOM_LEVELS"))));
  set(bindings, "currentTab", zx_import("./store-core.c", "currentTab"));
  set(bindings, "desktopCapabilities",
      zx_import("ziran/desktop/desktop", "desktopCapabilities"));
  set(bindings, "toggleSession", zx_import("./session.c", "toggleSession"));
  set(bindings, "toggleSize", zx_import("./geometry.c", "toggleSize"));
  set(bindings, "toggleFrame", zx_import("./geometry.c", "toggleFrame"));
  set(bindings, "togglePlacement",
      zx_import("./preview-pane.c", "togglePlacement"));
  set(bindings, "toggleTemplateHelp",
      zx_import("./store-core.c", "toggleTemplateHelp"));
  set(bindings, "toggleAutomount", zx_import("./devices.c", "toggleAutomount"));
  set(bindings, "toggleVolumeManager",
      zx_import("./devices.c", "toggleVolumeManager"));
  set(bindings, "configureVolumeManager",
      zx_import("./devices.c", "configureVolumeManager"));
  set(bindings, "setViewMode", zx_import("./store-core.c", "setViewMode"));
  set(bindings, "toggleHidden", zx_import("./store-core.c", "toggleHidden"));
  set(bindings, "changeZoom", zx_import("./store-core.c", "changeZoom"));
  set(bindings, "setUndoLimit", zx_import("./store-core.c", "setUndoLimit"));
  set(bindings, "beginShortcuts",
      zx_import("./shortcut-editor.c", "beginShortcuts"));
  set(bindings, "editToolbar", zx_import("./toolbar-editor.c", "editToolbar"));
  set(bindings, "manage", zx_import("./actions-ui.c", "manage"));
  set(bindings, "focusFiles", zx_import("./navigation.c", "focusFiles"));
  set(bindings, "ShortcutEditor",
      zx_import("./shortcut-editor.c", "ShortcutEditor"));
  set(bindings, "ToolbarEditor",
      zx_import("./toolbar-editor.c", "ToolbarEditor"));
  set(bindings, "ActionManager", zx_import("./actions-ui.c", "ActionManager"));
  set(bindings, "savedDeviceKeys", zx_import("./devices.c", "savedDeviceKeys"));
  set(bindings, "active", get(store, "active"));
  set(bindings, "tabs", get(store, "tabs"));
  set(bindings, "activePane", zx_import("./navigation-state", "activePane"));
  set(bindings, "split", zx_import("./navigation-state", "split"));
  set(bindings, "activatePane", zx_import("./navigation.c", "activatePane"));
  set(bindings, "orderResults", zx_import("./store-core.c", "orderResults"));
  set(bindings, "reload", zx_import("./store-core.c", "reload"));
  set(bindings, "hiddenNames", zx_import("./model", "hiddenNames"));
  set(bindings, "isHidden", zx_import("./model", "isHidden"));
  set(bindings, "loadActions", zx_import("./actions.c", "loadActions"));
  set(bindings, "actions", call(zx_import("./actions.c", "actionSignal")));
  set(bindings, "loadShortcuts",
      zx_import("./shortcut-state.c", "loadShortcuts"));
  set(bindings, "loadToolbar", zx_import("./toolbar-state.c", "loadToolbar"));
  set(bindings, "read", zxv_callback(readSetting));
  set(bindings, "write", zxv_callback(writeSetting));
  call(zx_import("./preferences.c", "loadPreferences"), bindings);
}

// Embedded windows can mount before startup has supplied the view bindings.
Value preferencesView(void) {
  if (!zx_truth(get(preferenceValue(str("preferencesOpen")), "value")))
    return zxv_null();
  return call(zx_import("./preferences.c", "Preferences"));
}
