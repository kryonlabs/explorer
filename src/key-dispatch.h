#include "menu-indices.h"
#include "state-access.h"
// The application links directly to its modules. The accelerator test supplies
// the same signal and callback interface with a recorder for file operations.
#define eq(a, b) zxv_equal(a, zx(b))
#define read(module, name) zx_get(get(module, name), "value")
#define store(name) get("./store-core.c", name)
#define state(name) zx_get(storeField(name), "value")
#define nav(name) get("./navigation.c", name)
#define activePane() zx_get(navField("activePane"), "value")
#define tab() zx_call(store("currentTab"))
#define is(s) eq(command, s)

static int remote(Value action) {
  return zx_truth(
      zx_call(get("./network-core.c", "remoteCommand"), activePane(), action));
}
static void contextMenu(void) {
  Value vp = zxv_viewport(), current = tab(), focus = zx_get(current, "focus");
  double x = zx_number(zx_get(vp, "width")) / 2,
         y = zx_number(zx_get(vp, "height")) / 2;
  if (zx_truth(zx_get(storeField("mountedParents"), zx_get(current, "cwd"))))
    zx_call(get("./network-core.c", "remoteMenu"), activePane(), x, y, focus);
  else
    zx_call(store("openContextMenu"), x, y, focus);
}

// Resolve once, then execute the stable command directly. Remapped shortcuts
// must not inherit modifiers or the original key from the incoming event.
static int execute(Value command) {
  if (is("F1"))
    zx_call(get("./help.c", "openHelp"));
  else if (is("F2"))
    zx_call(get("./bulk.c", "renameSelected"), zx_bool(0));
  else if (is("F3"))
    zx_call(nav("requestSplit"));
  else if (is("F4"))
    zx_call(store("openTerminalHere"));
  else if (is("F5") || is("BrowserRefresh") || is("Ctrl+R"))
    zx_call(store("reload"));
  else if (is("F6"))
    zx_call(nav("otherPane"));
  else if (is("F9"))
    zx_call(store("toggleSidebar"));
  else if (is("F10") || is("Alt+F"))
    zx_call(get("./menus.c", "openMenu"), 1);
  else if (is("Alt+E"))
    zx_call(get("./menus.c", "openMenu"), 2);
  else if (is("Alt+V"))
    zx_call(get("./menus.c", "openMenu"), 3);
  else if (is("Alt+G"))
    zx_call(get("./menus.c", "openMenu"), 4);
  else if (is("Alt+B"))
    zx_call(get("./menus.c", "openMenu"), 5);
  else if (is("Alt+H"))
    zx_call(get("./menus.c", "openMenu"), 6);
  else if (is("F12"))
    zx_call(get("./preview-pane.c", "togglePreview"));
  else if (is("Shift+F10"))
    contextMenu();
  else if (is("Delete")) {
    if (!remote(zx("trash")))
      zx_call(store("trashSelected"));
  } else if (is("Shift+Delete")) {
    if (!remote(zx("delete")))
      zx_call(store("askDelete"));
  } else if (is("BrowserSearch") || is("Ctrl+F"))
    zx_call(store("openPrompt"), "search", "");
  else if (is("BrowserForward") || is("Alt+ArrowRight"))
    zx_call(store("goForward"));
  else if (is("Backspace") || is("BrowserBack") || is("Alt+ArrowLeft"))
    zx_call(store("goBack"));
  else if (is("Escape")) {
    if (zx_truth(state("busy")))
      zx_call(store("cancelOperation"));
    else if (zx_truth(zx_get(tab(), "searching")))
      zx_call(store("reload"));
    else if (!remote(zx("unselect")))
      zx_call(store("clearSelection"));
  } else if (is("Alt+Enter")) {
    if (!remote(zx("properties")))
      zx_call(store("showProperties"));
  } else if (is("Alt+ArrowUp"))
    zx_call(store("goUp"));
  else if (is("Alt+Home"))
    zx_call(store("goHome"));
  else if (is("Alt+D") || is("Ctrl+L"))
    zx_call(store("editLocation"));
  else if (is("Ctrl+Shift+Tab") || is("Ctrl+PageUp"))
    zx_call(store("switchTab"), -1);
  else if (is("Ctrl+Tab") || is("Ctrl+PageDown"))
    zx_call(store("switchTab"), 1);
  else if (is("Ctrl+Shift+PageUp") || is("Ctrl+Shift+PageDown"))
    zx_call(store("moveTab"), is("Ctrl+Shift+PageUp") ? -1 : 1);
  else if (is("Ctrl+Shift+A")) {
    if (!remote(zx("unselect")))
      zx_call(store("clearSelection"));
  } else if (is("Ctrl+Shift+G"))
    zx_call(store("editGroup"));
  else if (is("Ctrl+Shift+E")) {
    if (!remote(zx("permissions")))
      zx_call(store("editPermissions"));
  } else if (is("Ctrl+Shift+N"))
    zx_call(get("./network-core.c", "newFolderHere"));
  else if (is("Ctrl+Shift+O") || is("Ctrl+N"))
    zx_call(nav("newWindow"), zx_bool(is("Ctrl+Shift+O")));
  else if (is("Ctrl+Shift+D"))
    return remote(zx("download"));
  else if (is("Ctrl+Shift+P")) {
    if (!remote(zx("openTab")))
      zx_call(store("openSelectedFolders"), zx_bool(0));
  } else if (is("Ctrl+Shift+I")) {
    if (!remote(zx("invert")))
      zx_call(store("invertSelection"));
  } else if (is("Ctrl+Shift+Z"))
    zx_call(store("redo"));
  else if (is("Ctrl+Shift+W") || is("Ctrl+Q"))
    zx_call(get("./windows.c", "closeWindows"), zx_bool(is("Ctrl+Shift+W")), zx_bool(0));
  else if (is("Ctrl+Shift+T"))
    zx_call(store("reopenTab"));
  else if (is("Ctrl+A")) {
    if (!remote(zx("selectAll")))
      zx_call(store("selectAll"));
  } else if (is("Ctrl+S"))
    zx_call(store("openPrompt"), "pattern", "");
  else if (is("Ctrl+C") || is("Ctrl+Insert") || is("Ctrl+X")) {
    int cut = is("Ctrl+X");
    if (!remote(cut ? zx("cut") : zx("copy")))
      zx_call(store("copySelection"), zx_bool(cut));
  } else if (is("Ctrl+V") || is("Shift+Insert"))
    zx_call(get("./network-core.c", "pasteHere"), zxv_undefined(), zxv_undefined());
  else if (is("Ctrl+H"))
    zx_call(store("toggleHidden"));
  else if (is("Ctrl+M"))
    zx_call(store("toggleMenubar"));
  else if (is("Ctrl+O")) {
    if (!remote(zx("open")))
      zx_call(store("activate"), zx_get(tab(), "focus"));
  } else if (is("Ctrl+D")) {
    if (!remote(zx("bookmark")))
      zx_call(store("addBookmarks"));
  } else if (is("Ctrl+P")) {
    if (!remote(zx("preview")))
      zx_call(get("./artwork.c", "previewSelection"));
  } else if (is("Ctrl+T"))
    zx_call(store("newTab"));
  else if (is("Ctrl+W"))
    zx_call(nav("closePaneTab"));
  else if (is("Ctrl+Z"))
    zx_call(store("undo"));
  else if (is("Ctrl+B") || is("Ctrl+E"))
    zx_call(nav("toggleSidePane"), zx_bool(is("Ctrl+E")));
  else if (is("Ctrl+1"))
    zx_call(store("setViewMode"), "icons");
  else if (is("Ctrl+2"))
    zx_call(store("setViewMode"), "list");
  else if (is("Ctrl+3"))
    zx_call(store("setViewMode"), "compact");
  else if (is("Ctrl+=") || is("Ctrl+0") || is("Ctrl+-"))
    zx_call(store("changeZoom"), is("Ctrl+0") ? 0 : is("Ctrl+-") ? -1 : 1);
  else if (zx_length(command) == 5 &&
           zx_truth(zx_method(command, "startsWith", "Alt+"))) {
    int index = zx_number(
        zx_method(zx("123456789"), "indexOf", zx_method(command, "slice", 4)));
    if (index < 0)
      return 0;
    zx_call(store("selectTab"), index);
  } else
    return 0;
  return 1;
}

static int fromLocation(Value command) {
  return is("Ctrl+Tab") || is("Ctrl+Shift+Tab") || is("Ctrl+PageDown") ||
         is("Ctrl+PageUp") || is("Ctrl+T") || is("Ctrl+W") ||
         is("Ctrl+Shift+T") || is("Ctrl+N") || is("Ctrl+Q") ||
         is("Ctrl+Shift+W") || is("Alt+ArrowUp") || is("Alt+Home") ||
         is("Alt+D") || is("Ctrl+L") || is("Ctrl+F") || is("F5") ||
         is("Ctrl+R") || is("BrowserBack") || is("BrowserForward") ||
         is("BrowserSearch") || is("BrowserRefresh");
}
static int dispatch(Value event) {
  if (zx_truth(zx_get(zx_call(get("./bulk.c", "bulkSignal")), "value")))
    return zx_truth(zx_call(get("./bulk.c", "bulkKey"), event));
  if (zx_truth(
          zx_get(zx_call(get("./marks-controller.c", "markValue"), "marksOpen"),
                 "value")) ||
      zx_truth(zx_get(zx_call(get("./preferences-state.c", "preferenceValue"),
                              "preferencesOpen"),
                      "value")))
    return 0;
  Value key = zx_get(event, "key"),
        pressed = zx_call(get("./shortcuts.c", "chord"), event);
  Value command = zx_call(get("./shortcut-state.c", "resolveShortcut"), pressed);
  if (zx_truth(state("editingLocation"))) {
    if (!fromLocation(command))
      return 0;
    zx_call(get("./location.c", "acceptLocation"), "");
  }
  if (zx_truth(
          zx_get(zx_call(get("./artwork.c", "artworkValue"), "imagePreview"),
                 "value"))) {
    if (eq(key, "Escape"))
      zx_set(zx_call(get("./artwork.c", "artworkValue"), "imagePreview"),
             "value", "");
    else if (eq(key, "ArrowLeft") || eq(key, "ArrowRight"))
      zx_call(get("./artwork.c", "stepPreview"), eq(key, "ArrowLeft") ? -1 : 1);
    else
      return 0;
    return 1;
  }
  if (zx_truth(zx_get(state("dialog"), "kind")))
    return 0;
  if (zx_truth(state("context"))) {
    if (!eq(key, "Escape"))
      return 0;
    zx_call(store("closeContextMenu"));
    return 1;
  }
  int menu = zx_number(state("menuIndex"));
  if (menu > 0) {
    if (menu < APPLICATION_MENU &&
        (eq(key, "ArrowLeft") || eq(key, "ArrowRight")))
      zx_call(get("./menus.c", "openMenu"),
              (menu + (eq(key, "ArrowLeft") ? 4 : 6)) % 6 + 1);
    else if (eq(key, "Escape") || is("F10"))
      zx_call(store("setMenuIndex"), 0);
    else
      return 0;
    return 1;
  }
  if (!zx_truth(zx_get(event, "ctrlKey")) &&
      !zx_truth(zx_get(event, "altKey")) && (eq(key, "/") || eq(key, "~"))) {
    zx_set(storeField("editingLocation"), "value", zx_bool(1));
    zx_call(get("./location.c", "updateLocation"), key);
    zxv_focus_caret(zx("explorer-address"), 1);
    return 1;
  }
  Value actions = zx_get(zx_call(get("./actions.c", "actionSignal")), "value");
  if (!zx_truth(command) || zxv_equal(command, pressed)) {
    for (int i = 0; i < zx_length(actions); i++)
      if (zxv_equal(zx_get(zx_get(actions, i), "shortcut"), pressed)) {
        zx_call(get("./dialogs.c", "runShortcut"), pressed);
        return 1;
      }
    if (!zx_truth(command))
      return 1;
  }
  if (zx_truth(zx_method(command, "startsWith", "menu.")))
    return zx_truth(zx_call(get("./menus.c", "runMenuShortcut"), command));
  return execute(command);
}
static Value handleExplorerKey(Value event) {
  Value before = tab();
  int handled = dispatch(event);
  // Navigation replaces the focused list node. Focus its replacement.
  if (handled) {
    Value after = tab();
    if (!zxv_equal(zx_get(before, "id"), zx_get(after, "id")) ||
        !zxv_equal(zx_get(before, "cwd"), zx_get(after, "cwd")))
      zx_call(nav("focusFiles"));
  }
  return zx_bool(handled);
}
