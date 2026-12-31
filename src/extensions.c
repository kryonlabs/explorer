#include "desktop-client.h"
#include "menu-indices.h"
#include "state-access.h"
#include <zx.h>
#define store(name) zx_import("./store-core.c", name)
#define gtk(name) zx_import("ziran/gtk3/view.c", name)
#define surface(name, props)                                                   \
  zx_call(zx_import("ziran/ui/surfaces.c", name), props)
#define read(signal) zx_get(signal, "value")
#define field(obj, key) zx_truth(zx_get(obj, key))
#define eq(value, text) zxv_equal(value, zx(text))
#define push(list, value) zxv_append(list, value)
#define error(message) zx_set(storeField("error"), "value", message)
static Value selection, paths, items, names, destinations, dropTarget, dropMove;
static int hasDesktop, allFolders, pump, providerMenuOpen;
static double lastPump = -100;
static unsigned queryId;
static Value current(void) { return read(storeField("dialog")); }
static int capable(Value key) {
  return field(zx_call(desktopCapabilitiesFn()), key);
}
static void request(Value op) {
  zx_call(desktopOperation("desktopRequest"), zx_props("op", op));
}
// The desktop provider holds the original files until activation or dismissal.
// File can also close via F10 or by switching to another menubar category.
static void closeProviderMenu(void) {
  if (providerMenuOpen && capable(zx("actions")))
    request(zx("dismissExtensions"));
  providerMenuOpen = 0;
}
void tickExtensions(double time) {
  Value menu = read(storeField("menuIndex"));
  if (providerMenuOpen && !eq(menu, 1) && !eq(menu, APPLICATION_MENU))
    closeProviderMenu();
  if (pump && time - lastPump >= 32) {
    lastPump = time;
    request(zx("pumpExtensions"));
  }
}
static int desktopAvailable(void) {
  Value path = storeField("desktopFolder");
  if (!zx_truth(path))
    return 0;
  Value result =
      zx_call(zx_import("ziran/namespace/filesystem.c", "filesystem_request"),
              zx_props("action", "stat", "path", path));
  Value entry = zx_get(result, "entry");
  return field(result, "ok") && zx_truth(entry) &&
         eq(zx_get(entry, "kind"), "directory") && !field(entry, "link");
}
static int foldersOnly(Value entries) {
  for (int i = 0; i < zx_length(entries); i++)
    if (!eq(zx_get(zx_get(entries, i), "kind"), "dir"))
      return 0;
  return zx_length(entries) > 0;
}
static Value sources(Value tab, Value entries) {
  Value result = zx_array();
  for (int i = 0; i < zx_length(entries); i++)
    push(result, zx_call(store("entryPath"), tab, zx_get(entries, i)));
  return result;
}
void sendSelectedFoldersOrLinks(Value link) {
  Value entries = zx_call(store("targets"));
  if (!zx_length(entries))
    return;
  Value files = sources(zx_call(store("currentTab")), entries);
  if (zx_truth(link)) {
    if (desktopAvailable())
      zx_call(store("sendSelection"), entries, files,
              storeField("desktopFolder"), zx_bool(1));
    else
      error("The Desktop folder is unavailable");
  } else if (foldersOnly(entries))
    zx_call(store("addFolderBookmarks"), files);
}
static void addDestination(Value path, Value cwd) {
  if (zx_truth(path) && zx_truth(zx_method(path, "startsWith", "/")) &&
      !zxv_equal(path, cwd) &&
      zx_number(zx_method(destinations, "indexOf", path)) < 0)
    push(destinations, path);
}
static void prepareSendTo(Value cwd) {
  destinations = zx_array();
  hasDesktop = desktopAvailable();
  allFolders = foldersOnly(selection);
  Value devices = read(deviceField("devices")),
        volumes = read(deviceField("volumes")),
        bookmarks = read(storeField("bookmarks"));
  for (int i = 0; i < zx_length(devices); i++)
    addDestination(zx_get(zx_get(devices, i), "path"), cwd);
  for (int i = 0; i < zx_length(volumes); i++) {
    Value path = zx_get(zx_get(volumes, i), "path");
    if (!eq(path, "/"))
      addDestination(path, cwd);
  }
  for (int i = 0; i < zx_length(bookmarks); i++)
    addDestination(zx_get(bookmarks, i), cwd);
}
static void display(Value kind, Value title, Value note) {
  Value next = zx_call(store("makeDialog"), "extensions");
  zx_set(next, "value", kind);
  zx_set(next, "title", title);
  zx_set(next, "note", note);
  zx_call(store("openDialog"), next);
}
static Value query(Value op, Value files) {
  queryId++;
  providerMenuOpen = 0;
  return zx_call(desktopOperation("desktopExtensions"),
                 zx_props("op", op, "paths", files));
}
static Value loadActions(Value op, int send) {
  Value note = zx("");
  items = zx_array();
  if (!send || capable(zx("actions"))) {
    Value result = query(op, paths);
    if (field(result, "ok"))
      items = zx_get(result, "items");
    else
      note = zx_get(result, "message");
  }
  // XDG discovery order reflects search paths, not the displayed names.
  if (send && zx_length(items) > 1)
    items = zx_call(zx_import("./model.c", "sortedEntries"), items, "name",
                    zx_bool(0));
  if (!zx_truth(note) && !zx_length(items) &&
      (!send || (!allFolders && !hasDesktop && !zx_length(destinations))))
    note = zx("No installed handler matches this selection.");
  return note;
}
// Keep the original selection through activation and the rename preview.
void showExtensions(Value op, Value explicitItems) {
  Value tab = zx_call(store("currentTab")), cwd = zx_get(tab, "cwd");
  selection =
      zx_truth(explicitItems) ? explicitItems : zx_call(store("targets"));
  paths = sources(tab, selection);
  Value title = zx("File actions");
  int send = eq(op, "sendTo"), settings = eq(op, "extensionSettings");
  if (eq(op, "folderActions")) {
    paths = zx_list(cwd);
    title = zx("Folder actions");
  } else if (settings) {
    paths = zx_array();
    title = zx("Extension settings");
  } else if (eq(op, "propertyPages")) {
    title = zx("Additional properties");
    if (!zx_length(paths))
      paths = zx_list(cwd);
  } else if (eq(op, "renamers"))
    title = zx("Rename with an extension");
  else if (send) {
    title = zx("Send To");
    prepareSendTo(cwd);
  }
  if (!zx_length(paths) && !settings) {
    error("Select a file or folder first");
    return;
  }
  display(op, title, loadActions(op, send));
}
Value offerDrop(Value source, Value destination, Value move) {
  if (!capable(zx("extensions")) || !eq(zx_get(current(), "kind"), "") ||
      zx_length(source) >= 512)
    return zx_bool(0);
  Value files = zx_list(destination);
  for (int i = 0; i < zx_length(source); i++)
    push(files, zx_get(source, i));
  Value result = query(zx("dropActions"), files);
  if (!field(result, "ok") || !zx_length(zx_get(result, "items"))) {
    request(zx("dismissExtensions"));
    return zx_bool(0);
  }
  items = zx_get(result, "items");
  paths = source;
  dropTarget = destination;
  dropMove = move;
  display(zx("dropActions"), zx("Drop files"), destination);
  return zx_bool(1);
}
static void focusFiles(void) {
  zx_call(zx_import("./navigation.c", "focusFiles"));
}
static void dismiss(void) {
  if (providerMenuOpen)
    closeProviderMenu();
  else {
    if (capable(zx("actions")))
      request(zx("dismissExtensions"));
    zx_call(store("closeDialog"));
  }
  focusFiles();
}
static void run(Value item) {
  Value result =
      zx_call(desktopOperation("activateExtension"),
              zx_props("op", "activateExtension", "id", zx_get(item, "id")));
  pump = 1;
  if (!field(result, "ok")) {
    dismiss();
    if (!eq(zx_get(result, "error"), "cancelled"))
      error(zx_get(result, "message"));
  } else if (!zxv_equal(zx_get(result, "names"), zxv_undefined())) {
    names = zx_get(result, "names");
    display(zx("previewNames"), zx("Preview rename"), zx(""));
  } else
    dismiss();
}
static void confirmRename(void) {
  Value title = zx_get(current(), "title"),
        problem = zx_call(store("submitRenameNames"), selection, paths, names);
  if (zx_truth(problem))
    display(zx("previewNames"), title, problem);
  else
    focusFiles();
}
static void drop(void) {
  dismiss();
  zx_call(store("pastePaths"), paths, dropMove, dropTarget);
}
static void bookmark(void) {
  dismiss();
  zx_call(store("addFolderBookmarks"), paths);
}
static void send(Value path) {
  dismiss();
  zx_call(store("sendSelection"), selection, paths, path, zx_bool(0));
}
static void linkDesktop(void) {
  dismiss();
  zx_call(store("sendSelection"), selection, paths, storeField("desktopFolder"),
          zx_bool(1));
}
static Value sendOptions(void) {
  Value rows = zx_array();
  if (allFolders)
    push(rows, zx_props("id", "sendShortcuts", "label",
                        "Side Pane (Add Bookmark)", "action", bookmark));
  if (hasDesktop)
    push(rows, zx_props("id", "sendDesktop", "label", "Desktop (Create Link)",
                        "action", linkDesktop));
  for (int i = 0; i < zx_length(destinations); i++) {
    Value path = zx_get(destinations, i);
    Value label = zx_call(store("bookmarkLabel"), path, zx_bool(1));
    push(rows, zx_props("id", zx_join("sendPath-", zx_text(i)), "label",
                        zx_join("Copy to ", label), "hint", path, "action",
                        zx_bind(send, path)));
  }
  return rows;
}
// The desktop holds one live extension query. Opening Send To replaces it.
// Bind File rows to the original paths and refuse a different or ambiguous
// command if the original handle has to be reacquired.
static int uniqueName(Value commands, Value name) {
  int matches = 0;
  for (int i = 0; i < zx_length(commands); i++)
    if (zxv_equal(zx_get(zx_get(commands, i), "name"), name))
      matches++;
  return matches == 1;
}
static void runFileAction(Value ctx) {
  int index = zx_number(zx_get(ctx, "index"));
  Value original = zx_get(ctx, "commands"), item = zx_get(original, index);
  if (queryId != zx_number(zx_get(ctx, "query"))) {
    Value result = query(zx_get(ctx, "op"), zx_get(ctx, "paths"));
    providerMenuOpen = 1;
    Value next = zx_get(result, "items"), name = zx_get(item, "name");
    if (!field(result, "ok") || index >= zx_length(next) ||
        !uniqueName(original, name) || !uniqueName(next, name) ||
        !zxv_equal(zx_get(zx_get(next, index), "name"), name) ||
        !field(zx_get(next, index), "enabled")) {
      dismiss();
      error("The extension action changed. Reopen File and try again.");
      return;
    }
    item = zx_get(next, index);
  }
  run(item);
}
Value extensionMenuItems(Value folder) {
  Value tab = zx_call(store("currentTab")), rows = zx_array();
  Value files = zx_truth(folder) ? zx_list(zx_get(tab, "cwd"))
                                 : sources(tab, zx_call(store("targets")));
  Value op = zx_truth(folder) ? zx("folderActions") : zx("fileActions");
  Value result = query(op, files);
  providerMenuOpen = 1;
  if (!field(result, "ok"))
    return rows;
  Value commands = zx_get(result, "items");
  for (int i = 0; i < zx_length(commands); i++) {
    Value item = zx_get(commands, i);
    Value ctx = zx_props("commands", commands, "index", i, "paths", files, "op",
                         op, "query", queryId);
    push(rows, zx_props("id", zx_join("extension-", zx_text(i)), "label",
                        zx_get(item, "name"), "disabled",
                        zx_bool(!field(item, "enabled")), "action",
                        zx_bind(runFileAction, ctx)));
  }
  return rows;
}
Value sendMenuItems(void) {
  Value tab = zx_call(store("currentTab"));
  selection = zx_call(store("targets"));
  paths = sources(tab, selection);
  if (!zx_length(paths))
    return zx_list(zx_props("id", "sendEmpty", "label",
                            "Select a file or folder first", "disabled",
                            zx_bool(1)));
  prepareSendTo(zx_get(tab, "cwd"));
  Value note = loadActions(zx("sendTo"), 1);
  Value rows = sendOptions();
  if (zx_length(rows) && zx_length(items))
    push(rows,
         zx_props("id", "sendSeparator", "kind", "separator", "label", ""));
  providerMenuOpen = 1;
  for (int i = 0; i < zx_length(items); i++) {
    Value item = zx_get(items, i);
    push(rows,
         zx_props("id", zx_join("recipient-", zx_text(zx_get(item, "id"))),
                  "label", zx_get(item, "name"), "disabled",
                  zx_bool(!field(item, "enabled")), "action",
                  zx_bind(run, item)));
  }
  if (zx_truth(note))
    push(rows,
         zx_props("id", "providerNote", "label", note, "disabled", zx_bool(1)));
  return rows;
}
static Value button(Value label, Value callback, int enabled) {
  Value widget = zx_call(gtk("gtk_button_new_with_label"), label);
  zx_call(gtk("gtk_widget_set_sensitive"), widget, zx_bool(enabled));
  zx_call(gtk("gtk_widget_show"), widget);
  Value node = zx_call(gtk("gtk3_render_widget"), widget),
        props = zx_get(node, "props");
  zx_set(props, "style", "");
  zx_set(props, "onClick", callback);
  return node;
}
static void sendButtons(Value body) {
  Value rows = sendOptions();
  for (int i = 0; i < zx_length(rows); i++) {
    Value row = zx_get(rows, i);
    Value node = button(zx_get(row, "label"), zx_get(row, "action"), 1);
    if (field(row, "hint"))
      zx_set(zx_get(node, "props"), "title", zx_get(row, "hint"));
    push(body, node);
  }
}
static Value opened(void) { return zx_bool(1); }
static Value title(void) { return zx_get(current(), "title"); }
static double width(void) { return 480; }
Value ExtensionDialog(void) {
  Value dialog = current(), kind = zx_get(dialog, "value"),
        note = zx_get(dialog, "note");
  int preview = eq(kind, "previewNames");
  Value body = zx_list(zx_element(
      "h2", zx_props("className", "explorer-modal-title"), zx_list(title())));
  if (preview) {
    for (int i = 0; i < zx_length(names) && i < zx_length(selection); i++) {
      Value text = zx_join(zx_get(zx_get(selection, i), "name"), " → ",
                           zx_get(names, i));
      push(body, zx_element("p", zx_props("className", "explorer-modal-line"),
                            zx_list(text)));
    }
  } else {
    if (eq(kind, "dropActions"))
      push(body, button(zx(zx_truth(dropMove) ? "Move Here" : "Copy Here"),
                        zxv_callback(drop), 1));
    if (eq(kind, "sendTo"))
      sendButtons(body);
    for (int i = 0; i < zx_length(items); i++) {
      Value item = zx_get(items, i);
      int enabled = field(item, "enabled");
      Value node = button(zx_get(item, "name"), zx_bind(run, item), enabled),
            props = zx_get(node, "props");
      zx_set(props, "className", "explorer-menu-item");
      zx_set(props, "autoFocus", zx_bool(i == 0 && enabled));
      push(body, node);
    }
  }
  push(body, zx_element("p",
                        zx_props("className", "explorer-modal-note", "when",
                                 zx_bool(zx_truth(note))),
                        zx_list(note)));
  Value buttons = zx_list(button(zx("Cancel"), zxv_callback(dismiss), 1));
  if (preview)
    push(buttons, button(zx("Rename"), zxv_callback(confirmRename), 1));
  Value children =
      zx_list(surface("ui_dialog_body", zx_props("children", body)),
              surface("ui_dialog_actions", zx_props("children", buttons)));
  return surface("ui_dialog",
                 zx_props("id", "explorer-extensions", "open", opened, "label",
                          title, "width", width, "scrollable", zx_bool(1),
                          "onCancel", dismiss, "children", children));
}
