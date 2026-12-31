#include "menu-indices.h"
#include "menu-ui.h"
#include "state-access.h"

static Value add(Value items, Value id, Value label, Value access,
                 int disabled) {
  Value item = zx_props("id", id, "label", label);
  if (zx_truth(access))
    zx_set(item, "accessKey", access);
  if (disabled)
    zx_set(item, "disabled", zx_bool(1));
  push(items, item);
  return item;
}
#define row(id, label, key, disabled)                                          \
  add(items, zx(id), zx(label), zx(key), disabled)
#define option(id, label, key, checked)                                        \
  zx_set(row(id, label, key, 0), "checked", zx_bool(checked))
#define separator() zx_set(row("sep", "", "", 0), "kind", "separator")
#define cap(name) zx_truth(zx_get(caps, name))
static int mountedAt(Value cwd) {
  return zx_truth(zx_get(storeField("mountedParents"), cwd));
}
static void fileItems(Value items, Value tab) {
  Value cwd = zx_get(tab, "cwd"), caps = capabilities(),
        pane = read(navField("activePane"));
  int mounted = mountedAt(cwd),
      virtualFolder = !mounted && zx_truth(zx_call(store("virtualName"), cwd));
  Value entries = mounted ? zx_array() : zx_call(store("targets"));
  int none = !mounted && zx_number(zx_method(zx_get(tab, "selected"), "indexOf",
                                             zx_bool(1))) < 0;
  int trash = zx_truth(zx_call(store("isTrash"))),
      recent = zx_truth(zx_call(store("isRecent"))), busy = flag("busy");
  int permanent =
      trash ||
      (mounted && !zx_truth(zx_call(network("remoteTrashAvailable"), pane)));
  int noTrash = !available("hasTrash");
  row("newTab", shortcut("New Tab", "Ctrl+T"), "T", 0);
  row("newWindow", shortcut("New Window", "Ctrl+N"), "W",
      !zx_truth(zx_call(store("canOpenWindow"), cwd)));
  if (zx_truth(zx_call(store("canReopen"))))
    row("reopen", shortcut("Reopen Closed Tab", "Ctrl+Shift+T"), "", 0);
  separator();
  row("newFolder", shortcut("Create Folder...", "Ctrl+Shift+N"), "F",
      virtualFolder);
  row("template", "Create Document from Template...", "D",
      trash || busy || virtualFolder);
  row("newFile", "New File", "", virtualFolder);
  separator();
  if (!none) {
    row("open", shortcut("Open", "Ctrl+O"), "O", 0);
    row("openTab", shortcut("Open in new tab", "Ctrl+Shift+P"), "", 0);
    row("openWindow", shortcut("Open in new window", "Ctrl+Shift+O"), "",
        !cap("newWindow"));
    Value search = zx_get(tab, "search"),
          remote = zx_truth(search) ? zx_get(search, "remote") : zx_null();
    if (zx_truth(remote) ||
        (zx_length(entries) == 1 && !trash &&
         (zx_truth(zx_get(tab, "searching")) || recent ||
          !zxv_equal(
              zx_call(zx_import("./model.c", "parentPath"),
                      zx_call(store("entryPath"), tab, zx_get(entries, 0))),
              cwd)))) {
      Value locations =
          zx_truth(remote) ? zx_get(remote, "locations") : zx_null();
      row("parent", "Open Item Location", "L",
          mounted &&
              zx_length(zx_call(
                  zx_import("./network-rules.c", "selectedLocations"), tab,
                  zx_truth(locations) ? locations : zx_array())) != 1);
    }
    if (!mounted && zx_truth(zx_call(store("canRun"), zx_get(tab, "focus"))))
      row("run", "Run as program…", "", 0);
    if (mounted)
      row("download", shortcut("Download", "Ctrl+Shift+D"), "", 0);
    separator();
    row("bulk", "Bulk Rename…", "", trash || busy);
    if (permanent)
      row("delete", shortcut("Delete Permanently...", "Delete"), "", busy);
    if (recent)
      row("removeRecent", "Remove from Recent", "", none || busy);
    if (!permanent &&
        (zx_truth(read(pref("showDelete"))) || (!mounted && noTrash)))
      row("delete", shortcut("Delete permanently…", "Shift+Delete"), "", none);
  }
  if (trash) {
    row("restore", "Restore", "", none || noTrash);
    row("restoreShow", "Restore and Show", "", none || noTrash);
    row("restoreTo", "Restore to Folder…", "", none || noTrash || busy);
    row("emptyTrash", "Empty Trash…", "", noTrash);
  }
  if (!none) {
    int choose = zx_truth(zx_call(store("canChooseApplication")));
    row("defaultApp", "Set default application…", "", !choose);
    row("openWith", "Open with…", "", !choose);
    row("marks", "Emblems and highlighting…", "", 0);
    row("preview", shortcut("Preview", "Ctrl+P"), "", 0);
    if (zx_length(entries) && !trash && !busy) {
      int folders = 1;
      for (int i = 0; i < zx_length(entries); i++)
        if (!eq(zx_get(zx_get(entries, i), "kind"), "dir")) {
          folders = 0;
          break;
        }
      if (folders)
        row("sendShortcuts", "Add folders to Shortcuts", "", 0);
      if (zx_truth(storeField("desktopFolder")))
        row("sendDesktop", "Create links on Desktop", "", 0);
    }
    row("sendTo", "Send To…", "", trash || busy);
    row("renamers", "Rename with Extension…", "",
        !cap("extensions") || trash || busy);
  } else if (!virtualFolder) {
    row("terminal", shortcut("Open Terminal Here", "F4"), "", !cap("terminal"));
  }
  separator();
  row("properties", shortcut("Properties...", "Alt+Enter"), "P", 0);
  separator();
  row("detach", "Detach Tab", "h", !zx_truth(zx_call(nav("canDetach"))));
  if (zx_length(state("tabs")) > 1)
    row("closeOthers", "Close Other Tabs", "", 0);
  row("closeWindows", shortcut("Close All Windows", "Ctrl+Shift+W"), "A",
      !cap("windowGroup"));
  row("closeTab", shortcut("Close Tab", "Ctrl+W"), "b", 0);
  row("closeWindow", shortcut("Close Window", "Ctrl+Q"), "C", 0);
}
static void editItems(Value items, Value tab) {
  Value cwd = zx_get(tab, "cwd"), caps = capabilities();
  int mounted = mountedAt(cwd), busy = flag("busy"),
      blocked = busy || flag("serverHistoryPending");
  int selected = mounted || zx_number(zx_method(zx_get(tab, "selected"),
                                                "indexOf", zx_bool(1))) >= 0;
  int local =
      !busy && !zx_truth(zx_call(store("isTrash"))) && !mounted && selected;
  Value undo = state("undoLabel"), redo = state("redoLabel");
  row("undo", shortcut(zx_truth(undo) ? undo : zx("Undo"), "Ctrl+Z"), "U",
      !zx_truth(undo) || blocked);
  row("redo", shortcut(zx_truth(redo) ? redo : zx("Redo"), "Ctrl+Shift+Z"), "o",
      !zx_truth(redo) || blocked);
  separator();
  row("cut", shortcut("Cut", "Ctrl+X"), "t",
      !selected || !available("canCopyFiles"));
  row("copy", shortcut("Copy", "Ctrl+C"), "C",
      !selected || !available("canCopyFiles"));
  row("paste", shortcut("Paste", "Ctrl+V"), "P",
      (!mounted && zx_truth(zx_call(store("virtualName"), cwd))) ||
          !available("canPasteFiles"));
  if (zx_truth(read(navField("split")))) {
    row("copyPane", "Copy to Other Pane", "", !selected);
    row("moveFiles", "Move to Other Pane", "", !selected);
  }
  separator();
  if (!zx_truth(zx_call(store("isTrash"))) &&
      (!mounted || zx_truth(zx_call(network("remoteTrashAvailable"),
                                    read(navField("activePane"))))))
    row("moveToTrash", shortcut("Move to Trash", "Delete"), "M",
        !selected || busy || (!mounted && !available("hasTrash")));
  row("selectAll", shortcut("Select all Files", "Ctrl+A"), "a", 0);
  row("pattern", shortcut("Select by Pattern...", "Ctrl+S"), "b", 0);
  row("invert", shortcut("Invert Selection", "Ctrl+Shift+I"), "I", 0);
  row("unselect", shortcut("Unselect all Files", "Escape"), "n", !selected);
  separator();
  row("duplicate", "Duplicate", "", !mounted && !local);
  row("makeLink", "Make Link", "k", !mounted && (!local || !cap("links")));
  row("rename", shortcut("Rename...", "F2"), "R", !selected || busy);
  separator();
  row("actions", "Configure custom actions...", "u", !cap("actions"));
  row("extensionSettings", "Extension Settings…", "", !cap("extensions"));
  row("shortcuts", "Keyboard shortcuts…", "", 0);
  row("preferences", "Preferences...", "e", 0);
  row("operations", "File operations…", "", 0);
}
static void mode(Value items, Value view, Value id, Value label, Value key) {
  Value item = add(items, id, label, key, 0);
  zx_set(item, "kind", "radio");
  zx_set(item, "checked", zx_bool(zxv_equal(view, id)));
}
static void appendViewModes(Value items) {
  Value view = zx_get(current(), "viewMode");
  mode(items, view, zx("icons"), shortcut("Icon View", "Ctrl+1"), zx("I"));
  mode(items, view, zx("list"), shortcut("List View", "Ctrl+2"), zx("L"));
  mode(items, view, zx("compact"), shortcut("Compact View", "Ctrl+3"), zx("C"));
}
static Value viewModeItems(void) {
  Value items = zx_array();
  appendViewModes(items);
  return items;
}
static void viewItems(Value items, Value tab) {
  int split = zx_truth(read(navField("split"))),
      tree = zx_truth(read(navField("treeVisible"))),
      sidebar = flag("sidebarVisible");
  row("reload", shortcut("Reload", "Ctrl+R"), "R", 0);
  option("split", shortcut("Split View", "F3"), "p", split);
  separator();
  row("sort", "Arrange Items...", "g", 0);
  row("clearView", "Reset folder view", "",
      !zx_truth(zx_call(zx_import("./preferences.c", "hasFolderSettings"))));
  row("columns", "Configure columns…", "", 0);
  row("toolbar", "Configure Toolbar...", "t", 0);
  option("hidden", shortcut("Show Hidden Files", "Ctrl+H"), "h",
         zx_truth(zx_get(tab, "showHidden")));
  option("places", shortcut("Places", "Ctrl+B"), "", sidebar && !tree);
  option(
      "previewPane", shortcut("Preview pane", "F12"), "",
      zx_truth(read(zx_call(zx_import("./preview-pane.c", "previewVisible")))));
  option("tree", shortcut("Folder tree", "Ctrl+E"), "", sidebar && tree);
  row("otherPane", shortcut("Other pane", "F6"), "", !split);
  row("movePane", "Move tab to other pane", "", !split);
  separator();
  row("zoomIn", shortcut("Zoom In", "Ctrl+="), "n",
      number(tab, "zoom") == zx_length(storeField("ZOOM_LEVELS")) - 1);
  row("zoomOut", shortcut("Zoom Out", "Ctrl+-"), "o", number(tab, "zoom") == 0);
  row("normal", shortcut("Normal Size", "Ctrl+0"), "z", 0);
  option("highlights", "Show File Highlight", "f",
         zx_truth(read(modelField("showHighlights"))));
  option("expandable", "Expandable folders in Details", "", flag("expandable"));
  option("menubar", shortcut("Menubar", "Ctrl+M"), "M", flag("menubarVisible"));
  option("statusbar", "Statusbar", "a",
         zx_truth(read(pref("statusbarVisible"))));
  option("pathbar", "Pathbar buttons", "", eq(state("locationBar"), "buttons"));
  option("entry", "Location entry", "", eq(state("locationBar"), "entry"));
  separator();
  appendViewModes(items);
}
static void goItems(Value items, Value tab) {
  Value caps = capabilities();
  row("parent", shortcut("Open Parent", "Alt+ArrowUp"), "P",
      eq(zx_get(tab, "cwd"), "/"));
  row("back", shortcut("Back", "Alt+ArrowLeft"), "B",
      !zx_length(zx_get(tab, "back")));
  row("forward", shortcut("Forward", "Alt+ArrowRight"), "F",
      !zx_length(zx_get(tab, "forward")));
  separator();
  row("computer", "Computer", "C", 0);
  row("home", shortcut("Home", "Alt+Home"), "H", 0);
  row("desktop", "Desktop", "D", !zx_truth(storeField("desktopFolder")));
  row("recent", "Recent", "R", !cap("recent"));
  row("trash", "Trash", "T", !available("hasTrash"));
  row("templates", "Templates", "e", !zx_truth(storeField("templateFolder")));
  separator();
  row("fileSystem", "File System", "i", 0);
  separator();
  row("network", "Browse Network", "N", !cap("network"));
  row("connect", "Connect to Server…", "",
      !cap("devices") || zx_truth(read(deviceField("deviceBusy"))));
  separator();
  row("location", shortcut("Open Location...", "Ctrl+L"), "O", 0);
  row("search", shortcut("Search for Files...", "Ctrl+F"), "S", 0);
  separator();
  row("previousTab", shortcut("Previous tab", "Ctrl+Shift+Tab"), "",
      zx_length(state("tabs")) < 2);
  row("nextTab", shortcut("Next tab", "Ctrl+Tab"), "",
      zx_length(state("tabs")) < 2);
}
static int bookmarkIndex(void) {
  return zx_number(
      zx_method(state("bookmarks"), "indexOf", zx_get(current(), "cwd")));
}
static void bookmarkItems(Value items) {
  Value marks = state("bookmarks");
  int index = bookmarkIndex(), count = zx_length(marks);
  for (int i = 0; i < count; i++) {
    Value path = zx_get(marks, i);
    row(zx_join("bm", path), zx_call(store("bookmarkLabel"), path, zx_bool(0)),
        "", 0);
  }
  if (count)
    separator();
  row("add", shortcut("Add Bookmark", "Ctrl+D"), "A", 0);
  if (zx_truth(zx_call(store("canImportBookmarks"))))
    row("import", "Import GTK bookmarks", "", 0);
  if (index < 0)
    return;
  row("renameMark", "Rename bookmark", "", index < 0);
  row("removeMark", "Remove bookmark", "", index < 0);
  row("upMark", "Move bookmark up", "", index <= 0);
  row("downMark", "Move bookmark down", "", index < 0 || index >= count - 1);
}
Value menuItems(int index) {
  Value items = zx_array();
  switch (index) {
  case 1:
    fileItems(items, current());
    break;
  case 2:
    editItems(items, current());
    break;
  case 3:
    viewItems(items, current());
    break;
  case 4:
    goItems(items, current());
    break;
  case 5:
    bookmarkItems(items);
    break;
  case 6:
    row("contents", shortcut("Contents", "F1"), "C", 0);
    separator();
    row("about", "About", "A", 0);
    break;
  }
  for (int i = 0; i < zx_length(items); i++) {
    Value item = zx_get(items, i);
    if (!zxv_equal(zx_get(item, "checked"), zxv_undefined()) &&
        !zx_truth(zx_get(item, "kind")))
      zx_set(item, "kind", "checkbox");
    Value id = zx_get(item, "id");
    // Keep saved shortcuts when moving the trash command from File to Edit.
    zx_set(item, "label",
           shortcut(zx_get(item, "label"),
                    commandId(eq(id, "moveToTrash") ? 1 : index, id)));
  }
  return items;
}
void aboutExplorer(void) {
  zx_call(
      store("openInfo"), "File Manager",
      zx_call(
          zx_import("./capabilities.c", "hostLimitations"),
          zx_list(
              "A portable file manager built with Ziran.",
              "Browse with tabs, independent split panes and the folder tree.",
              "Press F1 for file operations and your current keyboard "
              "shortcuts.")));
}
static void fileAction(Value id) {
  if (zx_truth(
          zx_call(network("remoteCommand"), read(navField("activePane")), id)))
    return;
  if (eq(id, "open"))
    zx_call(store("activate"), zx_get(current(), "focus"));
  else if (eq(id, "detach"))
    zx_call(nav("detachTab"));
  else if (eq(id, "delete"))
    zx_call(store("askDelete"));
  else if (eq(id, "run"))
    zx_call(store("askRun"), zx_get(current(), "focus"));
  else if (eq(id, "parent")) {
    Value entries = zx_call(store("targets"));
    if (zx_length(entries) == 1)
      zx_call(zx_import("./startup.c", "openItemLocation"),
              zx_call(store("entryPath"), zx_call(store("currentTab")),
                      zx_get(entries, 0)));
  } else if (eq(id, "sendDesktop") || eq(id, "sendShortcuts"))
    zx_call(zx_import("./extensions.c", "sendSelectedFoldersOrLinks"),
            zx_bool(eq(id, "sendDesktop")));
  else if (eq(id, "openTab"))
    zx_call(store("openSelectedFolders"), zx_bool(0));
  else if (eq(id, "openWindow"))
    zx_call(nav("newWindow"), zx_bool(1));
  else if (eq(id, "properties")) {
    zx_call(store("showProperties"));
  } else if (eq(id, "newWindow")) {
    zx_call(nav("newWindow"), zx_bool(0));
  } else if (eq(id, "moveToTrash")) {
    if (!zx_truth(zx_call(store("isTrash"))) && available("hasTrash"))
      zx_call(store("trashSelected"));
  } else if (eq(id, "removeRecent")) {
    zx_call(store("removeFromRecent"));
  } else if (eq(id, "restoreTo")) {
    zx_call(store("restoreToFolder"));
  } else if (eq(id, "restoreShow")) {
    zx_call(store("restoreSelected"), zx_bool(1));
  } else if (eq(id, "restore")) {
    zx_call(store("restoreSelected"));
  } else if (eq(id, "emptyTrash")) {
    zx_call(store("emptyTrash"));
  } else if (eq(id, "template")) {
    zx_call(store("chooseTemplate"));
  } else if (eq(id, "defaultApp")) {
    zx_call(store("openWith"), zx_bool(1));
  } else if (eq(id, "openWith")) {
    zx_call(store("openWith"));
  } else if (eq(id, "terminal")) {
    zx_call(store("openTerminalHere"));
  } else if (eq(id, "newFolder")) {
    zx_call(network("newFolderHere"));
  } else if (eq(id, "newFile")) {
    zx_call(network("newFileHere"));
  } else if (eq(id, "newTab")) {
    zx_call(store("newTab"));
  } else if (eq(id, "reopen")) {
    zx_call(store("reopenTab"));
  } else if (eq(id, "closeOthers")) {
    zx_call(store("closeOtherTabs"));
  } else if (eq(id, "closeWindow") || eq(id, "closeWindows")) {
    zx_call(zx_import("./windows.c", "closeWindows"),
            zx_bool(eq(id, "closeWindows")), zx_bool(0));
  } else if (eq(id, "closeTab")) {
    zx_call(nav("closePaneTab"));
  } else if (eq(id, "rename") || eq(id, "bulk")) {
    zx_call(zx_import("./bulk.c", "renameSelected"), zx_bool(eq(id, "bulk")));
  } else if (eq(id, "sendTo")) {
    zx_call(zx_import("./extensions.c", "showExtensions"), "sendTo");
  } else if (eq(id, "renamers")) {
    zx_call(zx_import("./extensions.c", "showExtensions"), "renamers");
  } else if (eq(id, "marks")) {
    zx_call(zx_import("./marks-controller.c", "openMarks"), zxv_undefined());
  } else if (eq(id, "preview")) {
    zx_call(zx_import("./artwork.c", "previewSelection"));
  }
}

static void editAction(Value id) {
  if (eq(id, "rename") || eq(id, "moveToTrash")) {
    fileAction(id);
    return;
  }
  if (zx_truth(
          zx_call(network("remoteCommand"), read(navField("activePane")), id)))
    return;
  if (eq(id, "undo")) {
    zx_call(store("undo"));
  } else if (eq(id, "redo")) {
    zx_call(store("redo"));
  } else if (eq(id, "makeLink")) {
    zx_call(store("makeLink"));
  } else if (eq(id, "cut")) {
    zx_call(store("copySelection"), zx_bool(1));
  } else if (eq(id, "copy")) {
    zx_call(store("copySelection"), zx_bool(0));
  } else if (eq(id, "paste")) {
    zx_call(network("pasteHere"), zxv_undefined(), zxv_undefined());
  } else if (eq(id, "copyPane") || eq(id, "moveFiles")) {
    zx_call(nav("transferToOtherPane"), zx_bool(eq(id, "moveFiles")));
  } else if (eq(id, "unselect")) {
    zx_call(store("clearSelection"));
  } else if (eq(id, "selectAll")) {
    zx_call(store("selectAll"));
  } else if (eq(id, "duplicate")) {
    zx_call(store("duplicateSelection"));
  } else if (eq(id, "pattern")) {
    zx_call(store("openPrompt"), "pattern", "");
  } else if (eq(id, "extensionSettings")) {
    zx_call(zx_import("./extensions.c", "showExtensions"), "extensionSettings");
  } else if (eq(id, "actions")) {
    zx_call(zx_import("./preferences.c", "openActions"));
  } else if (eq(id, "operations")) {
    zx_call(store("showOperations"));
  } else if (eq(id, "shortcuts")) {
    zx_call(zx_import("./preferences.c", "openShortcuts"));
  } else if (eq(id, "preferences")) {
    zx_call(zx_import("./preferences.c", "openPreferences"));
  } else if (eq(id, "invert")) {
    zx_call(store("invertSelection"));
  }
}

static void viewAction(Value id) {
  if (eq(id, "zoomIn"))
    zx_call(store("changeZoom"), 1);
  if (eq(id, "zoomOut"))
    zx_call(store("changeZoom"), -1);
  if (eq(id, "normal"))
    zx_call(store("changeZoom"), 0);
  if (eq(id, "highlights"))
    zx_call(zx_import("./preferences.c", "toggleHighlights"));
  if (eq(id, "expandable"))
    zx_call(zx_import("./preferences.c", "toggleExpandable"));
  if (eq(id, "split")) {
    zx_call(nav("requestSplit"));
  } else if (eq(id, "otherPane")) {
    zx_call(nav("otherPane"));
  } else if (eq(id, "movePane")) {
    zx_call(nav("moveTabToOtherPane"));
  } else if (eq(id, "toolbar")) {
    zx_call(zx_import("./preferences.c", "openToolbar"));
  } else if (eq(id, "clearView")) {
    zx_call(zx_import("./preferences.c", "clearFolderSettings"));
  } else if (eq(id, "sort")) {
    zx_call(store("openDialog"), zx_call(store("makeDialog"), "sort"));
  } else if (eq(id, "menubar")) {
    zx_call(store("toggleMenubar"));
  } else if (eq(id, "statusbar")) {
    zx_set(pref("statusbarVisible"), "value",
           zx_bool(!zx_truth(read(pref("statusbarVisible")))));
  } else if (eq(id, "columns")) {
    zx_call(zx_import("./column-state.c", "configureColumns"));
  } else if (eq(id, "previewPane")) {
    zx_call(zx_import("./preview-pane.c", "togglePreview"));
  } else if (eq(id, "tree")) {
    zx_call(nav("toggleSidePane"), zx_bool(1));
  } else if (eq(id, "icons")) {
    zx_call(store("setViewMode"), "icons");
  } else if (eq(id, "list")) {
    zx_call(store("setViewMode"), "list");
  } else if (eq(id, "compact")) {
    zx_call(store("setViewMode"), "compact");
  } else if (eq(id, "hidden")) {
    zx_call(store("toggleHidden"));
  } else if (eq(id, "places")) {
    zx_call(nav("toggleSidePane"), zx_bool(0));
  } else if (eq(id, "reload")) {
    zx_call(store("reload"));
  } else if (eq(id, "pathbar")) {
    zx_call(store("toggleLocationBar"), "buttons");
  } else if (eq(id, "entry")) {
    zx_call(store("toggleLocationBar"), "entry");
  }
}

static void goAction(Value id) {
  if (eq(id, "previousTab") || eq(id, "nextTab")) {
    zx_call(store("switchTab"), eq(id, "previousTab") ? -1 : 1);
    zx_call(nav("focusFiles"));
  } else if (eq(id, "back")) {
    zx_call(store("goBack"));
  } else if (eq(id, "forward")) {
    zx_call(store("goForward"));
  } else if (eq(id, "parent")) {
    zx_call(store("goUp"));
  } else if (eq(id, "home")) {
    zx_call(store("goHome"));
  } else if (eq(id, "desktop"))
    zx_call(store("navigateTracked"), storeField("desktopFolder"));
  else if (eq(id, "templates"))
    zx_call(store("visitTemplates"));
  else if (eq(id, "trash"))
    zx_call(store("showTrash"));
  else if (eq(id, "recent")) {
    zx_call(store("navigateTracked"), storeField("RECENT"));
  } else if (eq(id, "network")) {
    zx_call(store("navigateTracked"), storeField("NETWORK"));
  } else if (eq(id, "computer")) {
    zx_call(store("navigateTracked"), storeField("COMPUTER"));
  } else if (eq(id, "fileSystem")) {
    zx_call(store("navigateTracked"), "/");
  } else if (eq(id, "connect")) {
    zx_call(zx_import("./devices.c", "connectServer"));
  } else if (eq(id, "location")) {
    zx_call(store("editLocation"));
  } else if (eq(id, "search")) {
    zx_call(store("openPrompt"), "search", "");
  }
}

static void bookmarkAction(Value id) {
  if (eq(id, "import")) {
    zx_call(store("importBookmarks"));
    return;
  }
  if (eq(id, "add")) {
    if (!zx_truth(zx_call(network("remoteCommand"),
                          read(navField("activePane")), "bookmark")))
      zx_call(store("addBookmarks"));
    return;
  }
  Value marks = state("bookmarks");
  if (zx_length(id) > 2 && zx_truth(zx_method(id, "startsWith", "bm"))) {
    Value path = zx_method(id, "slice", 2);
    if (zx_number(zx_method(marks, "indexOf", path)) >= 0)
      zx_call(zx_import("./devices.c", "enterLocation"), path);
    return;
  }
  int index = bookmarkIndex();
  if (eq(id, "renameMark")) {
    zx_call(store("openBookmarkRename"), index);
  } else if (eq(id, "removeMark")) {
    zx_call(store("removeBookmark"), index);
  } else if (eq(id, "upMark")) {
    zx_call(store("moveBookmark"), index, -1);
  } else if (eq(id, "downMark")) {
    zx_call(store("moveBookmark"), index, 1);
  }
}

static void helpAction(Value id) {
  if (eq(id, "contents"))
    zx_call(zx_import("./help.c", "openHelp"));
  else if (eq(id, "shortcuts"))
    zx_call(zx_import("./preferences.c", "openShortcuts"));
  else if (eq(id, "about")) {
    aboutExplorer();
  }
}

static void selectItem(double index, Value id) {
  switch ((int)index) {
  case 1:
    fileAction(id);
    break;
  case 2:
    editAction(id);
    break;
  case 3:
    viewAction(id);
    break;
  case 4:
    goAction(id);
    break;
  case 5:
    bookmarkAction(id);
    break;
  case 6:
    helpAction(id);
    break;
  }
}
// Shortcuts must obey the current menu state, including remote actions.
Value runMenuShortcut(Value command) {
  if (eq(command, "menu.application")) {
    zx_call(zx_import("./application-menu.c", "openApplicationMenu"));
    return zx_bool(1);
  }
  Value parts = zx_method(command, "split", "."), group = zx_get(parts, 1),
        id = zx_method(zx_method(parts, "slice", 2), "join", ".");
  if (eq(group, "sort"))
    zx_call(store("sortCommand"), id);
  else if (eq(group, "status"))
    zx_call(store("toggleStatusField"), zx_number(id));
  else {
    int index = zx_number(group);
    if (index == 1 && eq(id, "moveToTrash"))
      index = 2;
    Value items = menuItems(index);
    for (int i = 0; i < zx_length(items); i++) {
      Value item = zx_get(items, i);
      if (zxv_equal(zx_get(item, "id"), id) &&
          !eq(zx_get(item, "kind"), "separator") &&
          !zx_truth(zx_get(item, "disabled"))) {
        selectItem(index, id);
        break;
      }
    }
  }
  return zx_bool(1);
}
static Value menuId(int index) {
  return zx_join("explorer-menu-", zx_method(category(index), "toLowerCase"));
}
void openMenu(int index) {
  Value items = menuItems(index);
  zx_call(store("setMenuIndex"), index);
  int first = zx_number(zx_call(zx_import("./menu-navigation.c", "menuTarget"),
                                "Home", items, -1));
  if (first >= 0)
    zxv_focus(
        zx_join(menuId(index), "-item-", zx_get(zx_get(items, first), "id")));
}
static Value label(double index) { return category(index); }
static Value rows(double index) { return menuItems(index); }
static Value opened(double index) {
  return zx_bool(zx_number(state("menuIndex")) == index);
}
static void change(double index, Value open) {
  zx_call(store("setMenuIndex"), zx_truth(open) ? index : 0);
}
static double editWidth(void) {
  double width = number(zxv_viewport(), "width") - 16;
  return width < 376 ? width : 376;
}
Value MenuBar(void) {
  Value menus = zx_array();
  for (int i = 1; i <= 6; i++) {
    Value props =
        zx_props("id", menuId(i), "label", zx_bind(label, i), "open",
                 zx_bind(opened, i), "onOpenChange", zx_bind(change, i),
                 "items", zx_bind(rows, i), "onSelect", zx_bind(selectItem, i));
    if (i == 2)
      zx_set(props, "width", editWidth);
    push(menus, zx_call(zx_import("ziran/mui/menu.c", "Menu"), props));
  }
  int index = zx_number(state("menuIndex"));
  return zx_element(
      "div",
      zx_props("className", "explorer-menubar", "when",
               zx_bool(flag("menubarVisible") || (index > 0 && index <= 6))),
      menus);
}
static Value switchLabel(void) { return zx("Switch view"); }
static Value trigger(Value icon) {
  return zx_element("span", zx_props("className", "explorer-switch-icon"),
                    zx_list(icon, "▾"));
}
Value viewSwitcherMenu(Value icon) {
  Value index = zx(VIEW_SWITCHER);
  return zx_call(zx_import("ziran/mui/menu.c", "Menu"),
                 zx_props("id", "explorer-switcher", "label", switchLabel,
                          "triggerClassName", "explorer-tool mode", "trigger",
                          zx_bind(trigger, icon), "open",
                          zx_bind(opened, index), "onOpenChange",
                          zx_bind(change, index), "items", viewModeItems,
                          "onSelect", viewAction));
}
