#include "controller-host.h"
#include "desktop-client.h"
#include "state-access.h"

static Value decodeComponent(Value name) { return zxv_decode_component(name); }
static void focusControl(Value id) { zxv_focus(id); }
static Value loadData(Value app, Value key, Value initial) {
  return zxv_read_data(app, key, initial);
}
static void saveData(Value app, Value key, Value data) {
  zxv_write_data(app, key, data);
}
static Value parseData(Value text) { return zxv_json_parse_safe(text); }
static Value serializeData(Value data) { return zxv_json_stringify(data); }
static Value isList(Value data) { return yes(zxv_is_array(data)); }
static Value isRecord(Value data) {
  return yes(zxv_is_array(data) || zxv_value_type(data) == ZXV_OBJECT);
}


// Resolve providers once. Signals and mutable maps are shared by every caller.
Value initializeStore(void) {
  if (truth(provider))
    return provider;
  bindStore(object());
  provide("./binding-state.c", "forgetBookmarkShortcut");
  set(provider, "allowParallelCopy",
      zx_import("./copy-state.c", "parallelCopyAllowed"));
  set(provider, "copyMode", copyField("copyMode"));
  set(provider, "directCopy", zx_import("./copy-state.c", "useDirectCopy"));
  set(provider, "mountedDevices", copyField("mountedDevices"));
  provide("./expanded.c", "closeBranches");
  provide("./expanded.c", "expandedRows");
  provide("./expanded.c", "refreshBranches");
  provide("./expanded.c", "tickBranches");
  Value guest = call(zx_import("./guest-apps.c", "guestMode"));
  provide("./guest-apps.c", "guestHandlers");
  provide("./guest-apps.c", "saveGuestDefault");
  provide("./guest-apps.c", "launchGuest");
  set(provider, "guestApps", get(guest, "guestApps"));
  provide("./guest-apps.c", "pollGuestApps");
  set(provider, "restricted", get(guest, "restricted"));
  provide("./locations.c", "bookmarkAddress");
  provide("./locations.c", "gtkBookmarks");
  provide("./locations.c", "localFilePath");
  provide("./locations.c", "serverAddress");
  provide("./locations.c", "userFolders");
  provide("./model.c", "addAllocation");
  provide("./model.c", "appendSizes");
  provide("./model.c", "baseName");
  provide("./model.c", "byteCount");
  provide("./model.c", "directoryEntries");
  provide("./file-type.c", "entryType");
  provide("./model.c", "fileEntry");
  provide("./model.c", "formatSize");
  provide("./model.c", "hiddenNames");
  provide("./model.c", "isHidden");
  provide("./model.c", "joinPath");
  provide("./model.c", "lastOf");
  provide("./model.c", "listDir");
  provide("./model.c", "matchSelectionPattern");
  provide("./model.c", "modifiedLabel");
  provide("./model.c", "parentPath");
  provide("./model.c", "permissions");
  provide("./model.c", "searchKey");
  provide("./model.c", "searchMatches");
  provide("./model.c", "sortedEntries");
  provide("./model.c", "toLower");
  provide("./rename.c", "expandedName");
  provide("./rename.c", "renameSelection");
  provide("./rename-plan.c", "planRenames");
  provide("./selection.c", "localSelection");
  set(provider, "decodeURIComponent", zxv_callback(decodeComponent));
  set(provider, "isList", zxv_callback(isList));
  set(provider, "isRecord", zxv_callback(isRecord));
  set(provider, "stringify", zxv_callback(serializeData));
  provide("./tab-path.c", "breadcrumbTrail");
  provide("./tab-path.c", "historyStep");
  provide("./tab-path.c", "isNetworkPath");
  provide("./tab-path.c", "normalize");
  provide("./tab-path.c", "resolveLocation");
  provide("./tab-path.c", "virtualLabel");
  provide("./tab-path.c", "visitHistory");
  set(provider, "focus", zxv_callback(focusControl));
  set(provider, "parseJson", zxv_callback(parseData));
  set(provider, "readData", zxv_callback(loadData));
  set(provider, "writeData", zxv_callback(saveData));
  provide("ziran/clipboard/clipboard", "writeFiles");
  set(provider, "chooseHandler", desktopOperation("chooseHandler"));
  set(provider, "desktopCapabilities", desktopCapabilitiesFn());
  set(provider, "desktopHandlers", desktopOperation("desktopHandlers"));
  set(provider, "desktopRequest", desktopOperation("desktopRequest"));
  set(provider, "inspectLauncher", desktopOperation("inspectLauncher"));
  set(provider, "recentFiles", desktopOperation("recentFiles"));
  set(provider, "closeDirectory",
      zx_import("ziran/namespace/directory.c", "directory_close"));
  set(provider, "openDirectory",
      zx_import("ziran/namespace/directory.c", "directory_open"));
  set(provider, "refreshDirectory",
      zx_import("ziran/namespace/directory.c", "directory_refresh"));
  set(provider, "tickDirectory",
      zx_import("ziran/namespace/directory.c", "directory_tick"));
  set(provider, "filesystem",
      zx_import("ziran/namespace/filesystem.c", "filesystem_request"));
  set(provider, "cancelFileJob",
      zx_import("ziran/namespace/operations.c", "cancel_file_job"));
  set(provider, "reverseFileJob",
      zx_import("ziran/namespace/operations.c", "reverse_file_job"));
  set(provider, "startFileJob",
      zx_import("ziran/namespace/operations.c", "start_file_job"));
  set(provider, "stepFileJob",
      zx_import("ziran/namespace/operations.c", "step_file_job"));
  set(provider, "env", zx_import("ziran/process/command.c", "zx_command_env"));
  set(provider, "ZOOM_LEVELS",
      listOf(num(16), num(24), num(32), num(48), num(64), num(96), num(128),
             num(160), num(192), num(256), num(512), num(1024)));
  set(provider, "DEFAULT_ZOOM", listOf(num(4), num(1), num(0)));
  set(provider, "HISTORY_LIMIT", num(64));
  set(provider, "includeSubfolders", zx_signal(yes(1)));
  set(provider, "includeServerSubfolders", zx_signal(yes(1)));
  set(provider, "matchAccents", zx_signal(yes(0)));
  set(provider, "matchCase", zx_signal(yes(0)));
  set(provider, "bookmarkLabels", zx_signal(object()));
  set(provider, "hiddenBookmarks", zx_signal(array()));
  set(provider, "homeDirectory", initializeFolders());
  set(provider, "desktopFolder", userFolder(str("DESKTOP"), str("Desktop")));
  set(provider, "templateFolder",
      userFolder(str("TEMPLATES"), str("Templates")));
  set(provider, "tabs", zx_signal(listOf(makeTab(host("homeDirectory")))));
  set(provider, "active", zx_signal(num(0)));
  set(provider, "clipboard",
      zx_signal(props("mode", str(""), "cwd", str(""), "names", array())));
  set(provider, "dialog", zx_signal(makeDialog(str(""))));
  set(provider, "status", zx_signal(str("")));
  set(provider, "error", zx_signal(str("")));
  set(provider, "sidebarVisible", zx_signal(yes(1)));
  set(provider, "menubarVisible", zx_signal(yes(1)));
  set(provider, "locationBar", zx_signal(str("entry")));
  set(provider, "locationText", zx_signal(str("")));
  set(provider, "editingLocation", zx_signal(yes(0)));
  set(provider, "menuIndex", zx_signal(num(0)));
  set(provider, "context", zx_signal(zxv_null()));
  set(provider, "bookmarks", zx_signal(loadBookmarks()));
  set(provider, "fileSupport",
      call(host("filesystem"), props("action", str("capabilities"))));
  set(provider, "NETWORK", str("network:///"));
  set(provider, "networkNames", object());
  set(provider, "mountedParents", object());
  set(provider, "networkRevision", zx_signal(num(0)));
  set(provider, "COMPUTER", str("computer:///"));
  set(provider, "RECENT", str("recent:///"));
  set(provider, "statusOptions",
      listOf(str("Display name"), str("File type"), str("Size"),
             str("Size in bytes"), str("Last modified"), str("Hidden items"),
             str("Free space"), str("Folder path"), str("Image dimensions")));
  set(provider, "statusFields",
      zx_signal(listOf(yes(1), yes(1), yes(1), yes(0), yes(0), yes(1), yes(1),
                       yes(1), yes(0))));
  set(provider, "closedTabs", zx_signal(array()));
  set(provider, "focusOpenedTabs", zx_signal(yes(1)));
  set(provider, "PREVIEW_LIMIT", num(64 * 1024));
  set(provider, "askScripts", zx_signal(yes(0)));
  set(provider, "linkedAddress", zx_signal(str("")));
  set(provider, "includePermissionContents", zx_signal(yes(0)));
  set(provider, "recursivePermissions", zx_signal(yes(0)));
  set(provider, "childMode", zx_signal(str("644")));
  set(provider, "groupChoices", zx_signal(array()));
  set(provider, "permissionAction", zx_signal(str("")));
  set(provider, "grantBits", zx_signal(num(0)));
  set(provider, "removeBits", zx_signal(num(0)));
  set(provider, "executeMask", num(0111));
  set(provider, "propertyPageSize", num(6));
  set(provider, "propertyError", zx_signal(str("")));
  set(provider, "expandable", zx_signal(yes(1)));
  Value sorts = array();
  push(sorts, props("mode", str("name"), "label", str("Name")));
  push(sorts, props("mode", str("size"), "label", str("Size")));
  push(sorts, props("mode", str("type"), "label", str("Type")));
  push(sorts, props("mode", str("modified"), "label", str("Modified")));
  push(sorts, props("mode", str("created"), "label", str("Created")));
  push(sorts, props("mode", str("accessed"), "label", str("Accessed")));
  push(sorts, props("mode", str("changed"), "label", str("Changed")));
  push(sorts, props("mode", str("extension"), "label", str("Extension")));
  push(sorts, props("mode", str("location"), "label", str("Location")));
  push(sorts, props("mode", str("deleted"), "label", str("Deleted")));
  push(sorts,
       props("mode", str("original"), "label", str("Original location")));
  push(sorts, props("mode", str("permissions"), "label", str("Permissions")));
  push(sorts, props("mode", str("owner"), "label", str("Owner")));
  push(sorts, props("mode", str("group"), "label", str("Group")));
  push(sorts, props("mode", str("links"), "label", str("Hard links")));
  set(provider, "sortOptions", sorts);
  set(provider, "undoLabel", zx_signal(str("")));
  set(provider, "redoLabel", zx_signal(str("")));
  set(provider, "busy", zx_signal(yes(0)));
  set(provider, "verifyCopies", zx_signal(yes(0)));
  set(provider, "verifyServerCopies", zx_signal(yes(0)));
  set(provider, "secondPaused", zx_signal(yes(0)));
  set(provider, "secondProgress", zx_signal(str("")));
  set(provider, "confirmTrash", zx_signal(yes(0)));
  set(provider, "queued", zx_signal(array()));
  set(provider, "paused", zx_signal(yes(0)));
  set(provider, "progress", zx_signal(str("")));
  set(provider, "operations", zx_signal(array()));
  set(provider, "serverHistoryPending", zx_signal(yes(0)));
  set(provider, "undoLimit", zx_signal(num(64)));
  set(provider, "revealPaths", zx_signal(array()));
  set(provider, "explainTemplates",
      zx_signal(yes(numberOf(call(host("readData"), str("explorer"),
                                  str("explain-templates"), str("1"))) == 1)));
  set(provider, "templatePageSize", zx_signal(num(50)));
  set(provider, "promptValue", zx_signal(str("")));
  return provider;
}

Value storeValue(Value key) { return get(initializeStore(), key); }
