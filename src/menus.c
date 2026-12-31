#include "menu-indices.h"
#include "menu-selection.h"
#include "menu-ui.h"
#include "state-access.h"

static Value hintSignal;
Value menuHint(void) {
  if (!zx_truth(hintSignal))
    hintSignal = zx_signal("");
  return hintSignal;
}
static void showHint(Value text) { zx_set(menuHint(), "value", text); }
static Value hintFor(Value id) {
  if (eq(id, "newTab"))
    return zx("Open a new tab for the displayed location");
  if (eq(id, "newWindow"))
    return zx("Open the current folder in a new window");
  if (eq(id, "newFolder"))
    return zx("Create a folder in the current location");
  if (eq(id, "parent"))
    return zx("Open the containing folder");
  if (eq(id, "back"))
    return zx("Return to the previous location");
  if (eq(id, "forward"))
    return zx("Go to the next location in the history");
  if (eq(id, "reload"))
    return zx("Reload the current folder");
  if (eq(id, "selectAll"))
    return zx("Select all files in the current folder");
  if (eq(id, "rename"))
    return zx("Rename the selected files");
  if (eq(id, "add"))
    return zx("Add the current folder to the bookmarks");
  if (eq(id, "contents"))
    return zx("Open File Manager help");
  return zxv_undefined();
}
static Value accelerator(Value item, Value key) {
  Value value = zx_call(zx_import("./shortcut-state.c", "shortcut"), key);
  if (zx_truth(value))
    zx_set(item, "accelerator",
           zx_call(zx_import("./shortcuts.c", "displayBinding"), value));
  return item;
}
static Value add(Value items, Value id, Value label, Value access,
                 int disabled) {
  Value item = zx_props("id", id, "label", label);
  Value hint = hintFor(id);
  if (zx_truth(hint))
    zx_set(item, "hint", menuText(hint));
  if (zx_truth(access))
    zx_set(item, "accessKey", access);
  if (disabled)
    zx_set(item, "disabled", zx_bool(1));
  push(items, item);
  return item;
}
static Value builtinRow(Value items, Value id, Value label, Value key,
                        int disabled) {
  return add(items, id, menuText(label), key, disabled);
}
#define mnemonic(en, es) (spanishUI() ? (es) : (en))
#define row(id, label, key, disabled)                                          \
  builtinRow(items, zx(id), zx(label), zx(key), disabled)
#define keyed(id, label, binding, key, disabled)                               \
  accelerator(row(id, label, key, disabled), zx(binding))
static void checkItem(Value item, int checked) {
  zx_set(item, "kind", "checkbox");
  zx_set(item, "checked", zx_bool(checked));
}
#define keyedOption(id, label, binding, key, checked)                          \
  checkItem(keyed(id, label, binding, key, 0), checked)
#define option(id, label, key, checked)                                        \
  checkItem(row(id, label, key, 0), checked)
#define separator()                                                            \
  zx_set(row(zx_join("sep-", zx_text(zx(zx_length(items)))), "", "", 0),       \
         "kind", "separator")
#define cap(name) zx_truth(zx_get(caps, name))
static int mountedAt(Value cwd) {
  return zx_truth(zx_get(storeField("mountedParents"), cwd));
}
// Only the open branch supplies selectable leaves. Keep its revisions paired
// with their names, even when two folders contain identically named files.
static Value templateActions;
static Value templateRows(Value branch) {
  Value path = zx_get(branch, "path"), prefix = zx_get(branch, "id");
  Value page = zx_call(store("menuTemplates"), path);
  Value items = zx_array(), names = zx_get(page, "names");
  for (int i = 0; i < zx_length(names); i++) {
    Value name = zx_get(names, i), id = zx_join(prefix, "-", zx_text(i));
    if (zx_truth(zx_method(name, "endsWith", "/"))) {
      Value label = zx_method(name, "slice", 0, -1);
      Value child = zx_call(zx_import("./model.c", "joinPath"), path, label);
      zx_set(add(items, id, label, zx(""), 0), "submenu",
             zx_bind(templateRows, zx_props("path", child, "id", id)));
    } else {
      add(items, id, name, zx(""), 0);
      zx_set(templateActions, id, zx_props("page", page, "index", i));
    }
  }
  if (!zx_length(names) && !eq(prefix, "template"))
    add(items, zx_join(prefix, "-empty"), zx_get(page, "text"), zx(""), 1);
  return items;
}
static Value documentItems(void) {
  templateActions = zx_object();
  Value items = templateRows(
      zx_props("path", storeField("templateFolder"), "id", "template"));
  if (zx_length(items))
    separator();
  accelerator(row("newFile", "Empty File", "E", 0),
              commandId(1, zx("newFile")));
  if (zx_length(items) == 1)
    accelerator(row("template", "Choose Template...", "T", 0),
                commandId(1, zx("template")));
  return items;
}
static Value providerActions, extensions;
static Value sendSubmenu(void) {
  Value rows = zx_call(zx_import("./extensions.c", "sendMenuItems"));
  providerActions = zx_object();
  for (int i = 0; i < zx_length(rows); i++) {
    Value item = zx_get(rows, i), id = zx_get(item, "id");
    if (zx_truth(zx_get(item, "action")) &&
        !zx_truth(zx_get(item, "disabled"))) {
      zx_set(providerActions, id, zx_get(item, "action"));
      accelerator(item, commandId(1, id));
    }
  }
  return rows;
}
static void sendItems(Value items, Value entries, int disabled) {
  if (zx_length(entries) && !disabled) {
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
  row("sendTo", "Send To…", "", disabled);
}
static Value applications, customRows, customTargets, customActions;
static int selectionIndex(void) {
  return zx_number(
      zx_method(zx_get(current(), "selected"), "indexOf", zx_bool(1)));
}
static Value actionRows(Value group) {
  Value rows = zx_call(zx_import("./action-command.c", "actionMenu"),
                       customActions, customTargets, group);
  for (int i = 0; i < zx_length(rows); i++) {
    Value item = zx_get(rows, i), id = zx_get(item, "id");
    if (eq(id, "submenu")) {
      Value path = zx_get(item, "group");
      zx_set(item, "id", zx_join("action-group-", path));
      zx_set(
          item, "label",
          zx_method(path, "slice", zx_truth(group) ? zx_length(group) + 1 : 0));
      zx_set(item, "submenu", zx_bind(actionRows, path));
    } else {
      Value action =
          zx_get(customActions, zx_number(zx_method(id, "slice", 7)));
      zx_set(item, "label", zx_get(action, "name"));
      if (zx_truth(zx_get(action, "shortcut")))
        zx_set(item, "accelerator", zx_get(action, "shortcut"));
      zx_set(item, "hint", zx_get(item, "description"));
    }
  }
  return rows;
}
static Value mountedSelection(Value tab) {
  Value listing = zx_call(network("networkListing"), zx_get(tab, "cwd"));
  Value rows = zx_call(network("networkRows"), read(navField("activePane")),
                       tab, listing);
  return zx_call(zx_import("./network-rules.c", "selectedLocations"), tab,
                 rows);
}
// Measure the displayed strings once per File popup. Handler names, plugin
// labels and remapped shortcuts use the desktop font and can vary by locale.
static Value labelWidths, keyWidths, fileMeasures;
static void measureColumn(Value nodes, Value widths, Value text) {
  if (!zx_truth(text))
    return;
  Value id = zx_join("explorer-file-measure-", zx_text(zx_length(nodes)));
  Value measure =
      zx_call(zx_import("ziran/ui/measure.c", "ui_text_width"), id, text);
  push(nodes, zx_get(measure, "measurements"));
  push(widths, zx_get(measure, "width"));
}
static void measureFileRows(Value items) {
  labelWidths = zx_array();
  keyWidths = zx_array();
  Value nodes = zx_array();
  for (int i = 0; i < zx_length(items); i++) {
    Value item = zx_get(items, i);
    measureColumn(nodes, labelWidths, zx_get(item, "label"));
    measureColumn(nodes, keyWidths, zx_get(item, "accelerator"));
  }
  fileMeasures = zx_element(
      "div", zx_props("style", "font-size:13px;height:0;overflow:clip"), nodes);
}
Value FileMeasurements(void) {
  int index = zx_number(state("menuIndex"));
  return index == 1 || index == APPLICATION_MENU ? fileMeasures
                                                 : zxv_undefined();
}
static void prepareMenu(int index) {
  fileMeasures = labelWidths = keyWidths = zx_null();
  templateActions = providerActions = applications = extensions = zx_null();
  customRows = customActions = customTargets = zx_null();
  if (index != 1)
    return;
  if (mountedAt(zx_get(current(), "cwd"))) {
    Value entries = mountedSelection(current());
    if (zx_length(entries) == 1 && zx_truth(zx_get(zx_get(entries, 0), "file")))
      applications = zx_call(store("fileApplications"), zx_get(entries, 0));
    return;
  }
  applications = zx_call(store("fileApplications"), zxv_undefined());
  int folder = selectionIndex() < 0;
  if (!flag("busy") && !zx_truth(zx_call(store("isTrash"))) &&
      zx_truth(zx_get(capabilities(), "extensions")) &&
      !(folder &&
        zx_truth(zx_call(store("virtualName"), zx_get(current(), "cwd")))))
    extensions = zx_call(zx_import("./extensions.c", "extensionMenuItems"),
                         zx_bool(folder));
  customActions = read(zx_call(zx_import("./actions.c", "actionSignal")));
  if (zx_length(customActions)) {
    customTargets = zx_call(zx_import("./run-action.c", "actionSelection"),
                            selectionIndex());
    customRows = actionRows(zx(""));
  }
}
static Value applicationItems(int choose) {
  Value items = zx_array();
  if (zx_truth(applications)) {
    Value apps = zx_get(applications, "alternatives");
    for (int i = 0; i < zx_length(apps); i++) {
      Value app = zx_get(apps, i);
      add(items, zx_join("handler-", zx_get(app, "id")), zx_get(app, "name"),
          zx(""), 0);
    }
    if (zx_length(items))
      separator();
  }
  row("openWith", "Open With Other Application...", "n", !choose);
  row("defaultApp", "Set Default Application...", "a", !choose);
  return items;
}
static void fileItems(Value items, Value tab, int nested) {
  Value cwd = zx_get(tab, "cwd"), caps = capabilities(),
        pane = read(navField("activePane"));
  int mounted = mountedAt(cwd),
      virtualFolder = !mounted && zx_truth(zx_call(store("virtualName"), cwd));
  Value entries = mounted ? mountedSelection(tab) : zx_call(store("targets"));
  int none = mounted ? !zx_length(entries) : selectionIndex() < 0;
  int files = mounted && !none, folders = mounted && !none;
  for (int i = 0; mounted && i < zx_length(entries); i++) {
    Value entry = zx_get(entries, i);
    files &= zx_truth(zx_get(entry, "file"));
    folders &=
        zx_truth(zx_get(entry, "browse")) && !zx_truth(zx_get(entry, "file"));
  }
  int trash = zx_truth(zx_call(store("isTrash"))),
      recent = zx_truth(zx_call(store("isRecent"))), busy = flag("busy");
  int permanent =
      trash ||
      (mounted && !zx_truth(zx_call(network("remoteTrashAvailable"), pane)));
  int noTrash = !available("hasTrash");
  keyed("newTab", "New Tab", "Ctrl+T", mnemonic("T", "P"), 0);
  keyed("newWindow", "New Window", "Ctrl+N", mnemonic("W", "N"),
        !zx_truth(zx_call(store("canOpenWindow"), cwd)));
  if (zx_truth(zx_call(store("canReopen"))))
    keyed("reopen", "Reopen Closed Tab", "Ctrl+Shift+T", "", 0);
  separator();
  keyed("newFolder", "Create Folder...", "Ctrl+Shift+N", mnemonic("F", "E"),
        virtualFolder);
  if (nested) {
    zx_set(row("createDocument", "Create Document", mnemonic("D", "M"),
               trash || busy || virtualFolder),
           "submenu", documentItems);
  } else {
    row("template", "Create Document from Template...", "D",
        trash || busy || virtualFolder);
    row("newFile", "New File", "", virtualFolder);
  }
  separator();
  if (!none) {
    int localMenu = nested && !mounted;
    Value defaults = nested && zx_truth(applications)
                         ? zx_get(applications, "defaults")
                         : zx("");
    Value label = zx_truth(defaults)
                      ? zx_join(menuText("Open With"), " \"", defaults, "\"")
                      : menuText("Open");
    accelerator(add(items, zx("open"), label, zx(mnemonic("O", "A")), 0),
                zx("Ctrl+O"));
    // Flat commands also serve shortcuts that open just the folders in a
    // mixed selection. Visible menus follow Thunar and require all folders.
    if (!nested || (mounted ? folders : onlyLocalFolders(entries))) {
      int count = zx_length(entries);
      accelerator(
          add(items, zx("openTab"), folderCommandLabel(count, 0), zx(""), 0),
          zx("Ctrl+Shift+P"));
      accelerator(add(items, zx("openWindow"), folderCommandLabel(count, 1),
                      zx(""), !cap("newWindow")),
                  zx("Ctrl+Shift+O"));
    }
    if (nested && mounted) {
      if (files)
        zx_set(row("applications", "Open With", mnemonic("n", "B"),
                   !cap("handlers")),
               "submenu", applicationItems(1));
      separator();
      Value send = row("destinations", "Send To", mnemonic("S", "V"), busy);
      Value destinations = zx_array();
      zx_set(send, "submenu", destinations);
      accelerator(builtinRow(destinations, zx("download"), zx("Download"),
                             zx("D"), busy),
                  zx("Ctrl+Shift+D"));
      if (folders)
        builtinRow(destinations, zx("bookmark"), zx("Add folders to Shortcuts"),
                   zx(""), 0);
    }
    if (localMenu) {
      int choose = zx_truth(zx_call(store("canChooseApplication")));
      zx_set(row("applications", "Open With", mnemonic("n", "B"),
                 !choose && !zx_truth(applications)),
             "submenu", applicationItems(choose));
      separator();
      zx_set(row("destinations", "Send To", mnemonic("S", "V"), trash || busy),
             "submenu", sendSubmenu);
    }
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
    if (mounted && !nested)
      keyed("download", "Download", "Ctrl+Shift+D", "", 0);
    if ((permanent && !nested) || recent || trash)
      separator();
    if (permanent && (!mounted || !nested))
      keyed("delete", "Delete Permanently...", "Delete", "", busy);
    if (recent)
      row("removeRecent", "Remove from Recent", "", none || busy);
  }
  if (trash) {
    row("restore", "Restore", "", none || noTrash);
    row("restoreShow", "Restore and Show", "", none || noTrash);
    row("restoreTo", "Restore to Folder…", "", none || noTrash || busy);
    row("emptyTrash", "Empty Trash…", "", noTrash);
  }
  int hasPlugins = nested && zx_truth(extensions) && zx_length(extensions);
  int hasCustom = nested && zx_truth(customRows) && zx_length(customRows);
  int terminal = 0;
  if (hasCustom || hasPlugins) {
    if (!none)
      separator();
    if (hasCustom)
      for (int i = 0; i < zx_length(customRows); i++)
        push(items, zx_get(customRows, i));
    if (hasPlugins)
      for (int i = 0; i < zx_length(extensions); i++) {
        Value item = zx_get(extensions, i);
        if (eq(zx_get(item, "label"), "Open Terminal Here"))
          terminal = 1;
        push(items, item);
      }
  }
  if (!none) {
    if (!nested) {
      int choose = zx_truth(zx_call(store("canChooseApplication")));
      row("defaultApp", "Set default application…", "", !choose);
      row("openWith", "Open with…", "", !choose);
    }
    Value parent = items;
    if (nested && !trash) {
      separator();
      Value more = row("additional", "Additional Actions", "i", 0);
      items = zx_array();
      zx_set(more, "submenu", items);
    }
    if (mounted && nested && permanent)
      keyed("delete", "Delete Permanently...", "Delete", "", busy);
    row("bulk", "Bulk Rename…", "", trash || busy);
    if (!permanent &&
        (zx_truth(read(pref("showDelete"))) || (!mounted && noTrash)))
      keyed("delete", "Delete permanently…", "Shift+Delete", "", none);
    if (!mounted)
      row("marks", "Emblems and highlighting…", "", 0);
    keyed("preview", "Preview", "Ctrl+P", "", 0);
    if (!mounted) {
      if (!nested)
        sendItems(items, entries, trash || busy);
      row("renamers", "Rename with Extension…", "",
          !cap("extensions") || trash || busy);
    }
    items = parent;
  } else if (!mounted && !virtualFolder && !terminal) {
    keyed("terminal", "Open Terminal Here", "F4", "", !cap("terminal"));
  }
  if (!eq(zx_get(zx_get(items, zx_length(items) - 1), "kind"), "separator"))
    separator();
  keyed("properties", "Properties...", "Alt+Enter", mnemonic("P", "D"), 0);
  separator();
  row("detach", "Detach Tab", mnemonic("h", "S"),
      !zx_truth(zx_call(nav("canDetach"))));
  if (zx_length(state("tabs")) > 1)
    row("closeOthers", "Close Other Tabs", "", 0);
  keyed("closeWindows", "Close All Windows", "Ctrl+Shift+W", mnemonic("A", "T"),
        !cap("windowGroup"));
  keyed("closeTab", "Close Tab", "Ctrl+W", mnemonic("b", "R"), 0);
  keyed("closeWindow", "Close Window", "Ctrl+Q", "C", 0);
}
static Value menuSelection(Value tab, int mounted) {
  if (mounted)
    return mountedSelection(tab);
  return selectionIndex() < 0 ? zx_array() : zx_call(store("targets"));
}
static Value pasteFolder(Value entries, int mounted) {
  if (!mounted && zx_truth(zx_call(store("isTrash"))))
    return zx_null();
  if (zx_length(entries) != 1)
    return zx_null();
  Value item = zx_get(entries, 0);
  int folder = mounted ? zx_truth(zx_get(item, "browse")) &&
                             !zx_truth(zx_get(item, "file"))
                       : eq(zx_get(item, "kind"), "dir");
  return folder ? item : zx_null();
}
static void editItems(Value items, Value tab) {
  Value cwd = zx_get(tab, "cwd"), caps = capabilities();
  int mounted = mountedAt(cwd), busy = flag("busy"),
      blocked = busy || flag("serverHistoryPending");
  Value entries = menuSelection(tab, mounted);
  int selected = zx_length(entries);
  int local =
      !busy && !zx_truth(zx_call(store("isTrash"))) && !mounted && selected;
  Value undo = state("undoLabel"), redo = state("redoLabel");
  // Spanish uses H for both commands. A disabled row must not swallow it.
  Value undoRow = keyed(
      "undo", zx_truth(undo) && !spanishUI() ? undo : zx("Undo"), "Ctrl+Z",
      mnemonic("U", zx_truth(undo) ? "H" : ""), !zx_truth(undo) || blocked);
  Value redoRow =
      keyed("redo", zx_truth(redo) && !spanishUI() ? redo : zx("Redo"),
            "Ctrl+Shift+Z", mnemonic("o", zx_truth(undo) ? "E" : "H"),
            !zx_truth(redo) || blocked);
  if (zx_truth(undo))
    zx_set(undoRow, "hint", undo);
  if (zx_truth(redo))
    zx_set(redoRow, "hint", redo);
  separator();
  keyed("cut", "Cut", "Ctrl+X", "t", !selected || !available("canCopyFiles"));
  keyed("copy", "Copy", "Ctrl+C", "C", !selected || !available("canCopyFiles"));
  if (selected && zx_truth(pasteFolder(entries, mounted)))
    row("into", "Paste Into Folder", "", busy || !available("canPasteFiles"));
  keyed("paste", "Paste", "Ctrl+V", "P",
        (!mounted && zx_truth(zx_call(store("virtualName"), cwd))) ||
            !available("canPasteFiles"));
  if (zx_truth(read(navField("split")))) {
    row("copyPane", "Copy to Other Pane", "", !selected);
    row("moveFiles", "Move to Other Pane", "", !selected);
  }
  if (!zx_truth(zx_call(store("isTrash"))) &&
      (!mounted || zx_truth(zx_call(network("remoteTrashAvailable"),
                                    read(navField("activePane"))))))
    keyed("moveToTrash", "Move to Trash", "Delete", "M",
          !selected || busy || (!mounted && !available("hasTrash")));
  separator();
  keyed("selectAll", "Select all Files", "Ctrl+A", mnemonic("a", "S"), 0);
  keyed("pattern", "Select by Pattern...", "Ctrl+S", mnemonic("b", "A"), 0);
  keyed("invert", "Invert Selection", "Ctrl+Shift+I", "I", 0);
  keyed("unselect", "Unselect all Files", "Escape", "n", !selected);
  separator();
  row("duplicate", "Duplicate", "", !selected || (!mounted && !local));
  row("makeLink", selected > 1 ? "Make Links" : "Make Link", mnemonic("k", "L"),
      !selected || (!mounted && (!local || !cap("links"))));
  keyed("rename", selected > 1 ? "Bulk Rename..." : "Rename...", "F2", "R",
        !selected || busy);
  separator();
  row("actions", "Configure custom actions...", mnemonic("u", "G"),
      !cap("actions"));
  row("extensionSettings", "Extension Settings…", "", !cap("extensions"));
  row("shortcuts", "Keyboard shortcuts…", "", 0);
  row("preferences", "Preferences...", mnemonic("e", "F"), 0);
  row("operations", "File operations…", "", 0);
}
static void mode(Value items, Value view, Value id, Value label, Value key) {
  Value item = builtinRow(items, id, label, key, 0);
  if (eq(id, "icons"))
    accelerator(item, zx("Ctrl+1"));
  if (eq(id, "list"))
    accelerator(item, zx("Ctrl+2"));
  if (eq(id, "compact"))
    accelerator(item, zx("Ctrl+3"));
  zx_set(item, "kind", "radio");
  zx_set(item, "checked", zx_bool(zxv_equal(view, id)));
}
static void appendViewModes(Value items) {
  Value view = zx_get(current(), "viewMode");
  mode(items, view, zx("icons"), zx("Icon View"), zx("I"));
  mode(items, view, zx("list"), zx("List View"), zx("L"));
  mode(items, view, zx("compact"), zx("Compact View"), zx("C"));
}
static Value viewModeItems(void) {
  Value items = zx_array();
  appendViewModes(items);
  return items;
}
static void locationItems(Value items, int nested) {
  option("pathbar", "Buttons Style", nested ? "B" : "",
         eq(state("locationBar"), "buttons"));
  option("entry", "Text Style", nested ? "T" : "",
         eq(state("locationBar"), "entry"));
}
static void sideItems(Value items, int nested) {
  int tree = zx_truth(read(navField("treeVisible"))),
      sidebar = flag("sidebarVisible");
  keyedOption("places", "Shortcuts", "Ctrl+B", nested ? mnemonic("S", "A") : "",
              sidebar && !tree);
  keyedOption("tree", "Tree", "Ctrl+E", nested ? mnemonic("T", "R") : "",
              sidebar && tree);
  keyedOption(
      "previewPane", "Image Preview", "F12", nested ? "I" : "",
      zx_truth(read(zx_call(zx_import("./preview-pane.c", "previewVisible")))));
}
static Value arrangeItems(Value tab) {
  Value items = zx_array(), sort = zx_get(tab, "sortMode");
  int reverse = zx_truth(zx_get(tab, "sortReverse"));
  mode(items, sort, zx("name"), zx("By Name"), zx("N"));
  mode(items, sort, zx("size"), zx("By Size"), zx("S"));
  mode(items, sort, zx("type"), zx("By Type"), zx("T"));
  mode(items, sort, zx("modified"), zx("By Modification Date"), zx("M"));
  separator();
  Value order = reverse ? zx("descending") : zx("ascending");
  mode(items, order, zx("ascending"), zx("Ascending"), zx("A"));
  mode(items, order, zx("descending"), zx("Descending"), zx("D"));
  separator();
  option("reverse", "Reversed Order", "R", reverse);
  for (int i = 0; i < zx_length(items); ++i) {
    Value item = zx_get(items, i);
    if (eq(zx_get(item, "kind"), "separator"))
      continue;
    Value key = zx_join("menu.sort.", zx_get(item, "id"));
    zx_set(item, "id", key);
    accelerator(item, key);
  }
  return items;
}
static void viewItems(Value items, Value tab, int nested) {
  int split = zx_truth(read(navField("split"))),
      details = eq(zx_get(tab, "viewMode"), "list");
  keyed("reload", "Reload", "Ctrl+R", mnemonic("R", "G"), 0);
  keyedOption("split", "Split View", "F3", mnemonic("p", "S"), split);
  if (split) {
    keyed("otherPane", "Other Pane", "F6", "", 0);
    row("movePane", "Move Tab to Other Pane", "", 0);
  }
  separator();
  Value location = nested ? zx_array() : items,
        side = nested ? zx_array() : items;
  locationItems(location, nested);
  sideItems(side, nested);
  if (nested) {
    zx_set(row("locationSelector", "Location Selector", "n", 0), "submenu",
           location);
    zx_set(row("sidePane", "Side Pane", mnemonic("S", "P"), 0), "submenu",
           side);
  }
  option("statusbar", "Statusbar", mnemonic("a", "E"),
         zx_truth(read(pref("statusbarVisible"))));
  keyedOption("menubar", "Menubar", "Ctrl+M", "M", flag("menubarVisible"));
  row("toolbar", "Configure Toolbar...", mnemonic("T", "B"), 0);
  separator();
  keyedOption("hidden", "Show Hidden Files", "Ctrl+H", mnemonic("H", "U"),
              zx_truth(zx_get(tab, "showHidden")));
  option("highlights", "Show File Highlight", mnemonic("F", "V"),
         zx_truth(read(modelField("showHighlights"))));
  if (details) {
    row("columns", "Configure Columns...", "", 0);
    option("expandable", "Expandable Folders", "", flag("expandable"));
  }
  separator();
  if (nested && !details)
    zx_set(row("arrange", "Arrange Items", mnemonic("g", "O"), 0), "submenu",
           arrangeItems(tab));
  row("sort", "Sort by...", "", 0);
  if (zx_truth(zx_call(zx_import("./preferences.c", "hasFolderSettings"))))
    row("clearView", "Reset Folder View", "", 0);
  separator();
  keyed("zoomIn", "Zoom In", "Ctrl+=", mnemonic("", "A"),
        number(tab, "zoom") == zx_length(storeField("ZOOM_LEVELS")) - 1);
  keyed("zoomOut", "Zoom Out", "Ctrl+-", mnemonic("o", "R"),
        number(tab, "zoom") == 0);
  keyed("normal", "Normal Size", "Ctrl+0", mnemonic("z", "T"), 0);
  separator();
  appendViewModes(items);
}
static void goItems(Value items, Value tab) {
  Value caps = capabilities();
  keyed("parent", "Open Parent", "Alt+ArrowUp", "P",
        eq(zx_get(tab, "cwd"), "/"));
  keyed("back", "Back", "Alt+ArrowLeft", "B", !zx_length(zx_get(tab, "back")));
  keyed("forward", "Forward", "Alt+ArrowRight", "F",
        !zx_length(zx_get(tab, "forward")));
  separator();
  row("computer", "Computer", "C", 0);
  keyed("home", "Home", "Alt+Home", "H", 0);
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
  keyed("location", "Open Location...", "Ctrl+L", "O", 0);
  keyed("search", "Search for Files...", "Ctrl+F", "S", 0);
  separator();
  keyed("previousTab", "Previous tab", "Ctrl+Shift+Tab", "",
        zx_length(state("tabs")) < 2);
  keyed("nextTab", "Next tab", "Ctrl+Tab", "", zx_length(state("tabs")) < 2);
}
static int bookmarkIndex(void) {
  return zx_number(
      zx_method(state("bookmarks"), "indexOf", zx_get(current(), "cwd")));
}
static void bookmarkItems(Value items) {
  Value marks = state("bookmarks");
  int index = bookmarkIndex(), count = zx_length(marks);
  keyed("add", "Add Bookmark", "Ctrl+D", "A", 0);
  if (count)
    separator();
  for (int i = 0; i < count; i++) {
    Value path = zx_get(marks, i);
    add(items, zx_join("bm", path),
        zx_call(store("bookmarkLabel"), path, zx_bool(1)), zx(""), 0);
  }
  if (zx_truth(zx_call(store("canImportBookmarks"))))
    row("import", "Import GTK bookmarks", "", 0);
  if (index < 0)
    return;
  row("renameMark", "Rename bookmark", "", index < 0);
  row("removeMark", "Remove bookmark", "", index < 0);
  row("upMark", "Move bookmark up", "", index <= 0);
  row("downMark", "Move bookmark down", "", index < 0 || index >= count - 1);
}
static Value buildItems(int index, int nested) {
  Value items = zx_array();
  switch (index) {
  case 1:
    fileItems(items, current(), nested);
    break;
  case 2:
    editItems(items, current());
    break;
  case 3:
    viewItems(items, current(), nested);
    break;
  case 4:
    goItems(items, current());
    break;
  case 5:
    bookmarkItems(items);
    break;
  case 6:
    keyed("contents", "Contents", "F1", "C", 0);
    separator();
    row("about", "About", "A", 0);
    break;
  }
  for (int i = 0; i < zx_length(items); i++) {
    Value item = zx_get(items, i), id = zx_get(item, "id");
    if (eq(zx_get(item, "kind"), "separator"))
      continue;
    // Keep saved shortcuts when moving the trash command from File to Edit.
    accelerator(item, commandId(eq(id, "moveToTrash") ? 1 : index, id));
    Value children = zx_get(item, "submenu");
    if (zx_truth(children) && zxv_value_type(children) != ZXV_FUNCTION &&
        !eq(id, "arrange")) {
      for (int k = 0; k < zx_length(children); k++) {
        Value child = zx_get(children, k);
        accelerator(child, commandId(index, zx_get(child, "id")));
      }
    }
  }
  if (nested && index == 1 && !zx_truth(labelWidths))
    measureFileRows(items);
  return items;
}
Value menuItems(int index) { return buildItems(index, 0); }
Value compactItems(int index) {
  prepareMenu(index);
  return buildItems(index, 1);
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
  } else if (eq(id, "into")) {
    Value tab = current(), folder = pasteFolder(menuSelection(tab, 0), 0);
    if (zx_truth(folder))
      zx_call(network("pasteHere"), zx_call(store("entryPath"), tab, folder),
              zxv_undefined());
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
  if (zx_truth(zx_method(id, "startsWith", "menu.sort."))) {
    zx_call(store("sortCommand"), zx_method(id, "slice", 10));
    return;
  }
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

void selectItem(double index, Value id) {
  switch ((int)index) {
  case 1:
    if (zx_truth(customActions) &&
        zx_truth(zx_method(id, "startsWith", "custom-"))) {
      Value action =
          zx_get(customActions, zx_number(zx_method(id, "slice", 7)));
      zx_call(zx_import("./run-action.c", "runAction"), action,
              selectionIndex());
      return;
    }
    if (zx_truth(applications) &&
        zx_truth(zx_method(id, "startsWith", "handler-"))) {
      Value remote = zx_get(applications, "remote"),
            handler = zx_method(id, "slice", 8);
      if (zx_truth(remote))
        zx_call(network("openServerItems"), zx_list(remote), zx_bool(0),
                handler, zxv_undefined());
      else
        zx_call(store("openWithApplication"), zx_get(applications, "path"),
                handler);
      return;
    }
    if (zx_truth(extensions) &&
        zx_truth(zx_method(id, "startsWith", "extension-"))) {
      Value item = zx_get(extensions, zx_number(zx_method(id, "slice", 10)));
      if (zx_truth(item) && !zx_truth(zx_get(item, "disabled")))
        zx_call(zx_get(item, "action"));
      return;
    }
    if (zx_truth(providerActions) && zx_truth(zx_get(providerActions, id))) {
      zx_call(zx_get(providerActions, id));
      return;
    }
    if (zx_truth(templateActions) && zx_truth(zx_get(templateActions, id))) {
      Value action = zx_get(templateActions, id);
      zx_call(store("chooseMenuTemplate"), zx_get(action, "page"),
              zx_get(action, "index"));
      return;
    }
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
        // A shortcut uses the current selection even after F10 closed a
        // submenu.
        if (index == 1)
          fileAction(id);
        else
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
  prepareMenu(index);
  Value items = buildItems(index, 1);
  showHint(zx(""));
  zx_call(store("setMenuIndex"), index);
  int first = zx_number(zx_call(zx_import("./menu-navigation.c", "menuTarget"),
                                "Home", items, -1));
  if (first >= 0) {
    Value hint = zx_get(zx_get(items, first), "hint");
    if (zx_truth(hint))
      showHint(hint);
    zxv_focus(
        zx_join(menuId(index), "-item-", zx_get(zx_get(items, first), "id")));
  }
}
static Value label(double index) { return menuText(category(index)); }
static Value rows(double index) { return buildItems(index, 1); }
static Value opened(double index) {
  return zx_bool(zx_number(state("menuIndex")) == index);
}
static void change(double index, Value open) {
  prepareMenu(zx_truth(open) ? index : 0);
  zx_call(store("setMenuIndex"), zx_truth(open) ? index : 0);
}
static double commandWidth(void) {
  double width = number(zxv_viewport(), "width") - 16;
  return width < 376 ? width : 376;
}
static double widest(Value widths) {
  double width = 0;
  for (int i = 0; zx_truth(widths) && i < zx_length(widths); i++) {
    double row = zx_number(zx_call(zx_get(widths, i)));
    if (row > width)
      width = row;
  }
  return width;
}
double fileMenuWidth(void) {
  // GTK reserves separate label and shortcut columns, even when their
  // widest strings occur on different rows. Include both gutters and gap.
  double width = widest(labelWidths) + widest(keyWidths) + 72;
  double limit = number(zxv_viewport(), "width") - 16;
  if (width < 278)
    width = 278;
  return width < limit ? width : limit;
}
static Value menuBarVisible(void) {
  int index = zx_number(state("menuIndex"));
  return zx_bool(flag("menubarVisible") || (index > 0 && index <= 6));
}
// Preserve the MUI menu models across frames while a submenu has focus.
Value MenuBar(void) {
  Value menus = zx_array();
  for (int i = 1; i <= 6; i++) {
    Value props =
        zx_props("id", menuId(i), "label", zx_bind(label, i), "open",
                 zx_bind(opened, i), "onOpenChange", zx_bind(change, i),
                 "items", zx_bind(rows, i), "onSelect", zx_bind(selectItem, i));
    zx_set(props, "onHint", showHint);
    if (i == 1)
      zx_set(props, "width", fileMenuWidth);
    else if (i == 2 || i == 4)
      zx_set(props, "width", commandWidth);
    push(menus, zx_call(zx_import("ziran/mui/menu.c", "Menu"), props));
  }
  return zx_element("div",
                    zx_props("className", "explorer-menubar", "when",
                             zx_binding(menuBarVisible, 0)),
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
