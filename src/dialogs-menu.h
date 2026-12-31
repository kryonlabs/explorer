#include "desktop-client.h"
#include "menu-selection.h"
#include "state-access.h"
#define contextText(key) zx_call(zx_import("./sidebar-labels.c", "sidebarLabel"), key)
// File, remote and navigation context menus.
static Value contextAction(Value id, Value index);

static Value unknownLocation(Value item) {
  return zx_bool(((!zx_truth(zx_get(item, "link"))) &&
                  (!zx_truth(zx_get(item, "file")))) &&
                 (!zx_truth(zx_get(item, "browse"))));
}

static Value notFile(Value item) {
  return zx_bool(!zx_truth(zx_get(item, "file")));
}

static Value cannotEnter(Value item) {
  return zx_bool(
      (!zx_truth(zx_get(item, "link"))) &&
      ((!zx_truth(zx_get(item, "browse"))) || zx_truth(zx_get(item, "file"))));
}

static Value cannotOpen(Value item) {
  return zx_bool(
      !zx_truth(zx_call(store("canOpenWindow"), zx_get(item, "uri"))));
}

static Value notFolder(Value item) {
  return zx_bool(
      ((!zx_truth(zx_get(item, "browse"))) || zx_truth(zx_get(item, "file"))) ||
      zx_truth(zx_get(item, "link")));
}

static Value cannotTrash(Value item) {
  return zx_bool(!zx_truth(zx_get(item, "canTrash")));
}

static Value remoteItems(void) {
  Value tab = zx_call(store("currentTab"));
  Value rows =
      zx_call(network("networkRows"), read(navField("activePane")), tab,
              zx_call(network("networkListing"), zx_get(tab, "cwd")));
  Value items = zx_call(zx_import("./network-rules.c", "selectedLocations"), tab, rows);
  Value menu = zx_array();
  if ((!zx_truth(zx_get(items, "length")))) {
    zx_method(menu, "push",
              zx_props("id", zx("newFolder"), "label", contextText("New folder")));
    zx_method(menu, "push",
              zx_props("id", zx("newFile"), "label", contextText("New file")));
    zx_method(
        menu, "push",
        zx_props("id", zx("template"), "label", contextText("Create from template…")));
    zx_method(
        menu, "push",
        zx_props("id", zx("paste"), "label", contextText("Paste"), "disabled",
                 zx_bool(!zx_truth(zx_call(capabilities("canPasteFiles"))))));
    zx_method(menu, "push",
              zx_props("id", zx("selectAll"), "label", contextText("Select all")));
  } else {
    if (((zxv_equal(zx_get(items, "length"), zx(1))) ||
         (!zx_truth(zx_method(items, "some", zx(unknownLocation))))))
      zx_method(menu, "push",
                zx_props("id", zx("open"), "label",
                         zx_call(zx_import("./shortcut-state.c", "shortcutLabel"),
                                 contextText("Open"), zx("Ctrl+O"))));
    if ((!zx_truth(zx_method(items, "some", zx(notFile))))) {
      if (zx_truth(zx_get(zx_call(desktopCapabilitiesFn()), "choose")))
        zx_method(menu, "push",
                  zx_props("id", zx("openWith"), "label", contextText("Open with…")));
      if (((zxv_equal(zx_get(items, "length"), zx(1))) &&
           zx_truth(zx_get(zx_call(desktopCapabilitiesFn()), "choose"))))
        zx_method(menu, "push",
                  zx_props("id", zx("defaultApp"), "label",
                           contextText("Set default application…")));
      if ((zxv_equal(zx_get(items, "length"), zx(1))))
        zx_method(menu, "push",
                  zx_props("id", zx("preview"), "label",
                           zx_call(zx_import("./shortcut-state.c", "shortcutLabel"),
                                   contextText("Preview"), zx("Ctrl+P"))));
    }
    if ((!zx_truth(zx_method(items, "some", zx(cannotEnter))))) {
      zx_method(menu, "push",
                zx_props("id", zx("openTab"), "label",
                         folderCommandLabel(zx_length(items), 0)));
      zx_method(menu, "push",
                zx_props("id", zx("openWindow"), "label",
                         folderCommandLabel(zx_length(items), 1),
                         "disabled", zx_method(items, "some", zx(cannotOpen))));
    }
    if ((!zx_truth(zx_method(items, "some", zx(notFolder))))) {
      if ((zxv_equal(zx_get(items, "length"), zx(1))))
        zx_method(
            menu, "push",
            zx_props(
                "id", zx("into"), "label", contextText("Paste into folder"), "disabled",
                zx_bool(!zx_truth(zx_call(capabilities("canPasteFiles"))))));
      zx_method(menu, "push",
                zx_props("id", zx("bookmark"), "label", contextText("Add bookmark")));
    }
    zx_method(
        menu, "push",
        zx_props("id", zx("cut"), "label", contextText("Cut"), "disabled",
                 zx_bool(!zx_truth(zx_call(capabilities("canCopyFiles"))))));
    zx_method(
        menu, "push",
        zx_props("id", zx("copy"), "label", contextText("Copy"), "disabled",
                 zx_bool(!zx_truth(zx_call(capabilities("canCopyFiles"))))));
    zx_method(menu, "push",
              zx_props("id", zx("duplicate"), "label", contextText("Duplicate")));
    zx_method(menu, "push",
              zx_props("id", zx("makeLink"), "label",
                       zx_call(zx_import("./shortcut-state.c", "shortcutLabel"),
                               contextText(zx_length(items) > 1 ? "Make Links"
                                                                : "Make link"),
                               zx("menu.2.makeLink"))));
    zx_method(menu, "push",
              zx_props("id", zx("download"), "label",
                       zx_call(zx_import("./shortcut-state.c", "shortcutLabel"),
                               contextText("Download"), zx("Ctrl+Shift+D"))));
    if (zx_truth(zx_call(zx_import("./network-rules.c", "canEditServerPermissions"), items)))
      zx_method(
          menu, "push",
          zx_props("id", zx("permissions"), "label",
                   zx_call(zx_import("./shortcut-state.c", "shortcutLabel"),
                           contextText("Change permissions…"), zx("Ctrl+Shift+E"))));
    Value canTrash =
        zx_bool(!zx_truth(zx_method(items, "some", zx(cannotTrash))));
    if (zx_truth(canTrash))
      zx_method(menu, "push",
                zx_props("id", zx("trash"), "label", contextText("Move to Trash…")));
    if (((!zx_truth(canTrash)) || zx_truth(read(preferences("showDelete")))))
      zx_method(
          menu, "push",
          zx_props("id", zx("delete"), "label", contextText("Delete permanently…")));
    if ((zxv_equal(zx_get(items, "length"), zx(1)))) {
      if (zx_truth((zx_truth(zx_get(tab, "search"))
                        ? zx_get(zx_get(tab, "search"), "remote")
                        : zxv_undefined())))
        zx_method(
            menu, "push",
            zx_props("id", zx("parent"), "label", contextText("Open Item Location")));
    }
    zx_method(menu, "push",
              zx_props("id", zx("rename"), "label",
                       ((zxv_equal(zx_get(items, "length"), zx(1)))
                            ? contextText("Rename…")
                            : contextText("Bulk Rename…"))));
  }
  zx_method(menu, "push",
            zx_props("id", zx("properties"), "label", contextText("Properties")));
  return menu;
}
static Value contextItems(Value index) {
  Value tab = zx_call(store("currentTab"));
  if ((zx_number(index) < 0)) {
    return zx_list(
        zx_props("id", zx("newFolder"), "label", contextText("New folder")),
        zx_props("id", zx("newFile"), "label", contextText("New file")),
        zx_props("id", zx("template"), "label", contextText("Create from template…"),
                 "disabled",
                 zx_bool(zx_truth(read(storeField("busy"))) ||
                         zx_truth(zx_call(store("isTrash"))))),
        zx_props("id", zx("paste"), "label", contextText("Paste"), "disabled",
                 zx_bool(!zx_truth(zx_call(capabilities("canPasteFiles"))))),
        zx_props("id", zx("selectAll"), "label", contextText("Select all")),
        zx_props("id", zx("reload"), "label", contextText("Reload")),
        zx_props("id", zx("terminal"), "label", contextText("Open Terminal here"),
                 "disabled",
                 zx_bool(!zx_truth(
                     zx_get(zx_call(desktopCapabilitiesFn()), "terminal")))),
        zx_props("id", zx("properties"), "label", contextText("Folder properties")));
  }
  Value entry = zx_get(zx_get(tab, "entries"), index);
  if ((zxv_equal(entry, zxv_undefined()))) {
    return zx_array();
  }
  Value selection = zx_call(store("targets"));
  int count = zx_length(selection), folders = onlyLocalFolders(selection);
  int singleFolder = folders && count == 1;
  return zx_method(
      zx_list(
          zx_props("id", zx("open"), "label", contextText("Open")),
          zx_props("id", zx("tab"), "label", folderCommandLabel(count, 0),
                   "disabled", zx_bool(!folders)),
          zx_props("id", zx("into"), "label", contextText("Paste into folder"),
                   "disabled",
                   zx_bool(!singleFolder || (!zx_truth(zx_call(capabilities(
                                                "canPasteFiles")))))),
          zx_props("id", zx("terminal"), "label",
                   zx_call(zx_import("./shortcut-state.c", "shortcutLabel"),
                           contextText("Open Terminal here"), zx("F4")),
                   "disabled",
                   zx_bool(!singleFolder ||
                           (!zx_truth(zx_get(zx_call(desktopCapabilitiesFn()),
                                             "terminal"))))),
          zx_props("id", zx("cut"), "label", contextText("Cut"), "disabled",
                   zx_bool(!zx_truth(zx_call(capabilities("canCopyFiles"))))),
          zx_props("id", zx("copy"), "label", contextText("Copy"), "disabled",
                   zx_bool(!zx_truth(zx_call(capabilities("canCopyFiles"))))),
          zx_props("id", zx("paste"), "label", contextText("Paste"), "disabled",
                   zx_bool(!zx_truth(zx_call(capabilities("canPasteFiles"))))),
          zx_props("id", zx("duplicate"), "label",
                   zx_call(zx_import("./shortcut-state.c", "shortcutLabel"),
                           contextText("Duplicate"), zx("menu.2.duplicate")),
                   "disabled",
                   zx_bool(zx_truth(read(storeField("busy"))) ||
                           zx_truth(zx_call(store("isTrash"))))),
          zx_props("id", zx("makeLink"), "label",
                   zx_call(zx_import("./shortcut-state.c", "shortcutLabel"),
                           contextText(count > 1 ? "Make Links" : "Make link"),
                           zx("menu.2.makeLink")),
                   "disabled",
                   zx_bool((zx_truth(read(storeField("busy"))) ||
                            zx_truth(zx_call(store("isTrash")))) ||
                           (!zx_truth(zx_get(zx_call(desktopCapabilitiesFn()),
                                             "links"))))),
          zx_props("id", zx("rename"), "label",
                   contextText(count > 1 ? "Bulk Rename..." : "Rename…")),
          zx_props("id", zx("preview"), "label", contextText("Preview")),
          zx_props("id", zx("openWith"), "label", contextText("Open with…"),
                   "disabled",
                   zx_bool(!zx_truth(zx_call(store("canChooseApplication")))))),
      "concat",
      (((zx_truth(zx_get(zx_call(zx_import("./guest-apps.c", "guestMode")),
                         "guestApps")) &&
         eq(zx_get(entry, "kind"), "file")) &&
        (zxv_equal(zx_get(zx_call(store("targets")), "length"), zx(1))))
           ? zx_list(zx_props("id", zx("defaultApp"), "label",
                              contextText("Set default application…")))
           : zx_array()),
      zx_list(
          zx_props("id", zx("window"), "label", folderCommandLabel(count, 1),
                   "disabled",
                   zx_bool(!folders ||
                           (!zx_truth(zx_get(zx_call(desktopCapabilitiesFn()),
                                             "newWindow"))))),
          zx_props(
              "id", zx("delete"), "label",
              (zx_truth(zx_call(store("isTrash")))
                   ? contextText("Restore")
                   : zx_call(zx_import("./shortcut-state.c", "shortcutLabel"),
                             contextText("Move to Trash"),
                             zx("menu.1.moveToTrash"))),
              "disabled",
              zx_bool(!zx_truth(zx_call(capabilities("hasTrash")))))),
      (zx_truth(zx_call(store("isRecent")))
           ? zx_list(zx_props(
                 "id", zx("removeRecent"), "label",
                 zx_call(zx_import("./shortcut-state.c", "shortcutLabel"),
                         contextText("Remove from Recent"),
                         zx("menu.1.removeRecent"))))
           : zx_array()),
      zx_list(
          zx_props("id", zx("permissions"), "label",
                   contextText("Change permissions…"), "disabled",
                   zx_bool(zx_truth(zx_get(entry, "link")) ||
                           zx_truth(zx_call(store("isTrash"))))),
          zx_props(
              "id", zx("changeGroup"), "label",
              zx_call(zx_import("./shortcut-state.c", "shortcutLabel"),
                      contextText("Change group…"), zx("Ctrl+Shift+G")),
              "disabled",
              zx_bool((zx_truth(zx_get(entry, "link")) ||
                       (zxv_equal(zx_get(entry, "gid"), zxv_undefined()))) ||
                      zx_truth(zx_call(store("isTrash"))))),
          zx_props("id", zx("marks"), "label",
                   contextText("Emblems and highlighting…")),
          zx_props("id", zx("permanent"), "label",
                   contextText("Delete permanently…")),
          zx_props("id", zx("properties"), "label",
                   contextText("Properties"))));
}
Value runShortcut(Value shortcut) {
  if ((!zx_truth(shortcut)))
    return zx_bool(0);
  Value tab = zx_call(store("currentTab"));
  if ((!zxv_equal(zx_method(zx_get(tab, "cwd"), "charAt", zx(0)), zx("/"))))
    return zx_bool(0);
  for (int i = 0; (i < zx_number(zx_get(read(zx_call(zx_import("./actions.c", "actionSignal"))),
                                        "length")));
       i++) {
    Value action = zx_get(read(zx_call(zx_import("./actions.c", "actionSignal"))), zx(i));
    if ((!zxv_equal(zx_get(action, "shortcut"), shortcut)))
      continue;
    Value index = zx_method(zx_get(tab, "selected"), "indexOf", zx_bool(1));
    if ((!zx_truth(zx_call(
            zx_import("./action-command.c", "actionMatches"), action,
            zx_call(zx_import("./run-action.c", "actionSelection"), index)))))
      return zx_bool(0);
    contextAction(zx_join("custom-", zx_text(i)), index);
    return zx_bool(1);
  }
  return zx_bool(0);
}
static Value contextAction(Value id, Value index) {
  if (eq(id, "editLauncher"))
    zx_call(store("editLauncher"), index);
  else if (eq(id, "run"))
    zx_call(store("askRun"), index);
  else if (eq(id, "sendTo"))
    zx_call(zx_import("./extensions.c", "showExtensions"), zx("sendTo"));
  else if (eq(id, "extensions"))
    zx_call(zx_import("./extensions.c", "showExtensions"),
            ((zx_number(index) < 0) ? zx("folderActions") : zx("fileActions")));
  else if (eq(id, "pages"))
    zx_call(zx_import("./extensions.c", "showExtensions"), zx("propertyPages"));
  else if ((zxv_equal(zx_method(id, "indexOf", zx("custom-")), zx(0)))) {
    zx_call(zx_import("./run-action.c", "runAction"),
            zx_get(read(zx_call(zx_import("./actions.c", "actionSignal"))),
                   zx(zx_number(zx_method(id, "slice", zx(7))))),
            index);
  } else if (eq(id, "newFolder")) {
    zx_call(network("newFolderHere"));
  } else if (eq(id, "template")) {
    zx_call(store("chooseTemplate"));
  } else if (eq(id, "newFile")) {
    zx_call(network("newFileHere"));
  } else if (eq(id, "paste")) {
    zx_call(network("pasteHere"), zxv_undefined(), zxv_undefined());
  } else if (eq(id, "selectAll")) {
    zx_call(store("selectAll"));
  } else if (eq(id, "reload")) {
    zx_call(store("reload"));
  } else if (eq(id, "open")) {
    zx_call(store("activate"), index);
  } else if (eq(id, "parent")) {
    Value tab = zx_call(store("currentTab"));
    if (zx_truth(zx_get(zx_get(tab, "entries"), index)))
      zx_call(zx_import("./startup.c", "openItemLocation"),
              zx_call(store("entryPath"), tab,
                      zx_get(zx_get(tab, "entries"), index)));
  } else if ((eq(id, "into") || eq(id, "tab"))) {
    Value tab = zx_call(store("currentTab"));
    Value entry = zx_get(zx_get(tab, "entries"), index);
    if (((zxv_equal(entry, zxv_undefined())) ||
         (!eq(zx_get(entry, "kind"), "dir"))))
      return zxv_undefined();
    Value path = zx_call(store("entryPath"), tab, entry);
    if (eq(id, "into"))
      zx_call(network("pasteHere"), path, zxv_undefined());
    else
      zx_call(store("openSelectedFolders"), zx_bool(0));
  } else if (eq(id, "cut")) {
    zx_call(store("copySelection"), zx_bool(1));
  } else if (eq(id, "copy")) {
    zx_call(store("copySelection"), zx_bool(0));
  } else if (eq(id, "duplicate")) {
    zx_call(store("duplicateSelection"));
  } else if (eq(id, "makeLink")) {
    zx_call(store("makeLink"));
  } else if (eq(id, "rename")) {
    zx_call(zx_import("./bulk.c", "renameSelected"), zx_bool(0));
  } else if (eq(id, "restoreTo")) {
    zx_call(store("restoreToFolder"));
  } else if (eq(id, "restoreShow")) {
    zx_call(store("restoreSelected"), zx_bool(1));
  } else if (eq(id, "removeRecent")) {
    zx_call(store("removeFromRecent"));
  } else if (eq(id, "delete")) {
    if (zx_truth(zx_call(store("isTrash")))) {
      zx_call(store("restoreSelected"));
    } else {
      zx_call(store("trashSelected"));
    }
  } else if (eq(id, "changeGroup")) {
    zx_call(store("editGroup"));
  } else if (eq(id, "permissions")) {
    zx_call(store("editPermissions"));
  } else if (eq(id, "marks")) {
    zx_call(zx_import("./marks-controller.c", "openMarks"), zxv_undefined());
  } else if (eq(id, "permanent")) {
    zx_call(store("askDelete"));
  } else if (eq(id, "preview")) {
    zx_call(artwork("previewSelection"));
  } else if (eq(id, "defaultApp")) {
    zx_call(store("openWith"), zx_bool(1));
  } else if (eq(id, "openWith")) {
    zx_call(store("openWith"));
  } else if (eq(id, "window")) {
    zx_call(navigation("newWindow"), zx_bool(1));
  } else if (eq(id, "terminal")) {
    zx_call(store("openTerminalHere"), index);
  } else if (eq(id, "properties")) {
    zx_call(store("showProperties"));
  }
  return zxv_undefined();
}

static Value placeItem(Value place, Value i) {
  return zx_props(
      "id", zx_text(i), "label",
      zx_join(
          zx_text((zx_truth(zx_get(read(placeField("visible")), i)) ? zx("✓ ")
                                                                    : zx(""))),
          zx_text(contextText(zx_get(place, "name")))));
}

static Value statusItem(Value name, Value i) {
  return zx_props(
      "id", zx_text(i), "label",
      zx_join(zx_text((zx_truth(zx_get(read(storeField("statusFields")), i))
                           ? zx("✓ ")
                           : zx(""))),
              zx_text(zx_call(zx_import("./shortcut-state.c", "shortcutLabel"),
                              contextText(name), zx_join("menu.status.", zx_text(i))))));
}

static Value bookmarkItem(Value path) {
  return zx_props(
      "id", path, "label",
      zx_join(zx_text(((zx_number(zx_method(read(storeField("hiddenBookmarks")),
                                            "indexOf", path)) < 0)
                           ? zx("✓ ")
                           : zx(""))),
              zx_text(zx_call(store("bookmarkLabel"), path, zx_bool(1)))));
}

static Value navigationItems(Value scope, Value index) {
  if (eq(scope, "tree")) {
    Value branch = (zx_truth(read(storeField("context")))
                        ? zx_get(read(storeField("context")), "branch")
                        : zxv_undefined());
    Value path = (zx_truth(branch) ? zx_get(branch, "path") : zxv_undefined());
    if ((!zx_truth(path)))
      return zx_array();
    Value items = zx_list(
        zx_props("id", zx("open"), "label", contextText("Open")),
        zx_props("id", zx("new"), "label", contextText("Open in new tab")),
        zx_props("id", zx("window"), "label", contextText("Open in new window"),
                 "disabled",
                 zx_bool(!zx_truth(zx_call(store("canOpenWindow"), path)))),
        zx_props("id", zx("folder"), "label", contextText("New folder…"), "disabled",
                 zx_bool(zx_truth(read(storeField("busy"))) ||
                         zx_truth(zx_call(store("insideTrash"), path)))),
        zx_props("id", zx("bookmark"), "label", contextText("Add bookmark"), "disabled",
                 zx_bool(zx_number(zx_method(read(storeField("bookmarks")),
                                             "indexOf", path)) >= 0)),
        zx_props("id", zx("terminal"), "label", contextText("Open Terminal here"),
                 "disabled",
                 zx_bool(!zx_truth(
                     zx_get(zx_call(desktopCapabilitiesFn()), "terminal")))));
    if (((!eq(path, "/")) &&
         (!zx_truth(zx_call(store("insideTrash"), path))))) {
      zx_method(
          items, "push",
          zx_props("id", zx("cut"), "label", contextText("Cut"), "disabled",
                   zx_bool(!zx_truth(zx_call(capabilities("canCopyFiles"))))));
      zx_method(
          items, "push",
          zx_props("id", zx("copy"), "label", contextText("Copy"), "disabled",
                   zx_bool(!zx_truth(zx_call(capabilities("canCopyFiles"))))));
    }
    zx_method(
        items, "push",
        zx_props("id", zx("into"), "label", contextText("Paste into folder"), "disabled",
                 zx_bool((!zx_truth(zx_call(capabilities("canPasteFiles")))) ||
                         zx_truth(zx_call(store("insideTrash"), path)))));
    if ((((!eq(path, "/")) &&
          (!zx_truth(zx_call(store("insideTrash"), path)))) &&
         zx_truth(zx_get(branch, "revision")))) {
      zx_method(items, "push",
                zx_props("id", zx("rename"), "label", contextText("Rename…"), "disabled",
                         read(storeField("busy"))));
      if (zx_truth(zx_call(capabilities("hasTrash"))))
        zx_method(items, "push",
                  zx_props("id", zx("trash"), "label", contextText("Move to Trash…"),
                           "disabled", read(storeField("busy"))));
    }
    zx_method(items, "push",
              zx_props("id", zx("properties"), "label", contextText("Properties")));
    return items;
  }
  if (eq(scope, "devices"))
    return zx_call(zx_import("./devices.c", "deviceChoices"));
  if (eq(scope, "places"))
    return zx_method(placeField("sidebar"), "map", zx(placeItem));
  if ((eq(scope, "place") || eq(scope, "bookmark"))) {
    Value mark = zx_bool(eq(scope, "bookmark"));
    Value path =
        (zx_truth(mark) ? zx_get(read(storeField("bookmarks")), index)
                        : zx_get(zx_get(placeField("sidebar"), index), "path"));
    Value items = zx_list(
        zx_props("id", zx("open"), "label", contextText("Open")),
        zx_props("id", zx("new"), "label", contextText("Open in new tab")),
        zx_props("id", zx("window"), "label", contextText("Open in new window"),
                 "disabled",
                 zx_bool(!zx_truth(zx_call(store("canOpenWindow"), path)))));
    Value local = zx_bool(zxv_equal(zx_method(path, "charAt", zx(0)), zx("/")));
    Value server = zx_bool(
        zx_truth(zx_call(zx_import("./locations.c", "serverAddress"), path)) &&
        zx_truth(zx_get(zx_call(desktopCapabilitiesFn()), "network")));
    if ((zx_truth(local) || zx_truth(server))) {
      zx_method(items, "push",
                zx_props("id", zx("folder"), "label", contextText("New folder…"),
                         "disabled",
                         zx_bool(zx_truth(local) &&
                                 zx_truth(read(storeField("busy"))))));
      zx_method(
          items, "push",
          zx_props("id", zx("into"), "label", contextText("Paste into folder"),
                   "disabled",
                   zx_bool(!zx_truth(zx_call(capabilities("canPasteFiles"))))));
      if (zx_truth(local)) {
        if (zx_truth(zx_get(zx_call(desktopCapabilitiesFn()), "terminal")))
          zx_method(items, "push",
                    zx_props("id", zx("terminal"), "label",
                             contextText("Open Terminal here")));
        zx_method(items, "push",
                  zx_props("id", zx("properties"), "label", contextText("Properties")));
      }
    }
    if (eq(path, "trash:///"))
      zx_method(items, "push",
                zx_props("id", zx("empty"), "label", contextText("Empty Trash…")));
    if (zx_truth(mark)) {
      zx_method(items, "push",
                zx_props("id", zx("rename"), "label", contextText("Rename bookmark…")));
      zx_method(items, "push",
                zx_props("id", zx("up"), "label", contextText("Move up"), "disabled",
                         zx_bool(zxv_equal(index, zx(0)))));
      zx_method(
          items, "push",
          zx_props("id", zx("down"), "label", contextText("Move down"), "disabled",
                   zx_bool(zxv_equal(
                       index, zx(zx_number(zx_get(read(storeField("bookmarks")),
                                                  "length")) -
                                 1)))));
      zx_method(items, "push",
                zx_props("id", zx("hide"), "label", contextText("Hide from sidebar")));
      zx_method(items, "push",
                zx_props("id", zx("remove"), "label", contextText("Remove bookmark")));
    } else
      zx_method(items, "push",
                zx_props("id", zx("hide"), "label", contextText("Hide from Places")));
    return items;
  }
  if (eq(scope, "status"))
    return zx_method(storeField("statusOptions"), "map", zx(statusItem));
  if (eq(scope, "tabs"))
    return zx_list(
        zx_props("id", zx("new"), "label", contextText("New tab")),
        zx_props("id", zx("window"), "label", contextText("Open in new window"),
                 "disabled",
                 zx_bool(!zx_truth(
                     zx_call(store("canOpenWindow"),
                             zx_get(zx_call(store("currentTab")), "cwd"))))),
        zx_props("id", zx("detach"), "label", contextText("Detach tab"), "disabled",
                 zx_bool(!zx_truth(zx_call(navigation("canDetach"))))),
        zx_props("id", zx("left"), "label", contextText("Move tab left"), "disabled",
                 zx_bool(zxv_equal(read(storeField("active")), zx(0)))),
        zx_props("id", zx("right"), "label", contextText("Move tab right"), "disabled",
                 zx_bool(zxv_equal(
                     read(storeField("active")),
                     zx(zx_number(zx_get(read(storeField("tabs")), "length")) -
                        1)))),
        zx_props("id", zx("other"), "label", contextText("Move to other pane")),
        zx_props("id", zx("reopen"), "label", contextText("Reopen closed tab"),
                 "disabled", zx_bool(!zx_truth(zx_call(store("canReopen"))))),
        zx_props(
            "id", zx("others"), "label", contextText("Close other tabs"), "disabled",
            zx_bool(zx_number(zx_get(read(storeField("tabs")), "length")) < 2)),
        zx_props("id", zx("close"), "label", contextText("Close tab")));
  if (eq(scope, "bookmarks"))
    return zx_method(read(storeField("bookmarks")), "map", zx(bookmarkItem));
  Value paths =
      (eq(scope, "back") ? zx_get(zx_call(store("currentTab")), "back")
                         : zx_get(zx_call(store("currentTab")), "forward"));
  Value items = zx_array();
  for (int i = zx_number(zx(zx_length(paths) - 1)); (i >= 0); i--)
    zx_method(items, "push",
              zx_props("id", zx("jump"), "label", zx_get(paths, zx(i))));
  return items;
}
static Value navigationAction(Value scope, Value index, Value id,
                              Value distance) {
  if (eq(scope, "status"))
    zx_call(store("toggleStatusField"), zx(zx_number(id)));
  else if (eq(scope, "devices"))
    zx_call(zx_import("./devices.c", "toggleDevice"), id);
  else if (eq(scope, "bookmarks"))
    zx_call(store("toggleBookmark"), id);
  else if (eq(scope, "places"))
    zx_call(zx_import("./interaction-state.c", "toggleSidebarPlace"),
            zx(zx_number(id)));
  else if ((eq(scope, "bookmark") || eq(scope, "place"))) {
    Value path = (eq(scope, "place")
                      ? zx_get(zx_get(placeField("sidebar"), index), "path")
                      : zx_get(read(storeField("bookmarks")), index));
    if (eq(id, "open"))
      zx_call(zx_import("./devices.c", "enterLocation"), path);
    else if (eq(id, "new"))
      zx_call(zx_import("./devices.c", "enterLocation"), path, zx("tab"));
    else if (eq(id, "window"))
      zx_call(navigation("openFolderWindow"), path);
    else if ((((eq(id, "folder") || eq(id, "into")) || eq(id, "terminal")) ||
              eq(id, "properties"))) {
      if (zx_truth(zx_call(zx_import("./locations.c", "serverAddress"), path))) {
        if (eq(id, "into"))
          zx_call(network("pasteHere"), path, zx_bool(1));
        else if (eq(id, "folder"))
          zx_call(network("remoteName"), zxv_undefined(), zx_bool(0), path);
      } else {
        Value folder = zx_call(store("inspectFolder"), path);
        if ((!zx_truth(folder)))
          return zxv_undefined();
        if ((zx_truth(zx_call(store("insideTrash"), path)) &&
             (eq(id, "folder") || eq(id, "into")))) {
          zx_set(storeField("error"), "value",
                 contextText("Choose a folder outside Trash"));
          return zxv_undefined();
        }
        if (eq(id, "into"))
          zx_call(network("pasteHere"), path, zx_bool(0));
        else
          zx_call(store("sidebarFolderAction"), id, folder);
      }
      if (zx_truth(dialogKind()))
        return zxv_undefined();
    } else if ((eq(id, "hide") && eq(scope, "bookmark")))
      zx_call(store("toggleBookmark"), path);
    else if (eq(id, "hide"))
      zx_call(zx_import("./interaction-state.c", "toggleSidebarPlace"), index);
    else if (eq(id, "empty")) {
      zx_call(store("emptyTrash"));
      return zxv_undefined();
    } else if (eq(id, "rename")) {
      zx_call(store("openBookmarkRename"), index);
      return zxv_undefined();
    } else if (eq(id, "remove"))
      zx_call(store("removeBookmark"), index);
    else
      zx_call(store("moveBookmark"), index, (eq(id, "up") ? zx(-1) : zx(1)));
  } else if (eq(id, "jump"))
    zx_call(store("jumpHistory"), zx_bool(eq(scope, "back")), distance);
  else if (eq(id, "new"))
    zx_call(store("newTab"));
  else if (eq(id, "window"))
    zx_call(navigation("newWindow"), zx_bool(0));
  else if (eq(id, "detach"))
    zx_call(navigation("detachTab"));
  else if (eq(id, "other"))
    zx_call(navigation("moveTabToOtherPane"));
  else if (eq(id, "reopen"))
    zx_call(store("reopenTab"));
  else if (eq(id, "others"))
    zx_call(store("closeOtherTabs"));
  else if (eq(id, "close"))
    zx_call(navigation("closePaneTab"));
  else
    zx_call(store("moveTab"), (eq(id, "left") ? zx(-1) : zx(1)));
  zx_call(navigation("focusFiles"));
  return zxv_undefined();
}

static Value menuPosition(Value data) {
  Value state = zx_get(data, "state");
  Value screen = zx_get(data, "screen");
  double x = zx_truth(state) ? zx_number(zx_get(state, "x")) : 0;
  double y = zx_truth(state) ? zx_number(zx_get(state, "y")) : 0;
  double right =
      zx_number(zx_get(screen, "width")) - zx_number(zx_get(data, "width")) - 6;
  double bottom = zx_number(zx_get(screen, "height")) -
                  zx_number(zx_get(data, "height")) - 6;
  return zx_props("x", fmax(6, fmin(x, right)), "y", fmax(6, fmin(y, bottom)));
}

static Value switchGroup(Value data, Value path) {
  Value state = zx_get(data, "state");
  {
    if ((!zx_truth(state)))
      return zxv_undefined();
    zx_set(storeField("context"), "value",
           updated(state, zx("actionGroup"), path));
    zxv_focus(zx_join("explorer-context-item-",
                      zx_text((zx_truth(path) ? zx(1) : zx(0)))));
  }
  return zxv_undefined();
}
static Value menuKey(Value data, Value event) {
  Value group = zx_get(data, "group");
  Value changeGroup = zx_get(data, "changeGroup");
  Value parentGroup = zx_get(data, "parentGroup");
  Value item = zx_get(data, "item");
  Value items = zx_get(data, "items");
  Value i = zx_get(data, "i");
  {
    if ((zx_truth(group) && eq(zx_get(event, "key"), "ArrowLeft"))) {
      zx_call(changeGroup, parentGroup);
      return zx_bool(1);
    }
    if (((zx_truth(zx_get(item, "group")) &&
          eq(zx_get(item, "id"), "submenu")) &&
         eq(zx_get(event, "key"), "ArrowRight"))) {
      zx_call(changeGroup, zx_get(item, "group"));
      return zx_bool(1);
    }
    Value next = zx_call(zx_import("./menu-navigation.c", "menuTarget"),
                         zx_get(event, "key"), items, i);
    if ((zx_number(next) < 0))
      return zx_bool(0);
    zxv_focus(zx_join("explorer-context-item-", zx_text(next)));
    return zx_bool(1);
  }
  return zxv_undefined();
}
static Value selectMenuItem(Value data) {
  Value item = zx_get(data, "item");
  Value changeGroup = zx_get(data, "changeGroup");
  Value applications = zx_get(data, "applications");
  Value scope = zx_get(data, "scope");
  Value state = zx_get(data, "state");
  Value index = zx_get(data, "index");
  Value i = zx_get(data, "i");
  {
    if ((!zxv_equal(zx_get(item, "group"), zxv_undefined()))) {
      zx_call(changeGroup, zx_get(item, "group"));
      return zxv_undefined();
    }
    zx_call(store("closeContextMenu"));
    if ((zx_truth(applications) &&
         (zxv_equal(zx_method(zx_get(item, "id"), "indexOf", zx("app-")),
                    zx(0))))) {
      if (zx_truth(zx_get(applications, "remote")))
        zx_call(network("openServerItems"),
                zx_list(zx_get(applications, "remote")), zx_bool(0),
                zx_method(zx_get(item, "id"), "slice", zx(4)), zxv_undefined());
      else
        zx_call(store("openWithApplication"), zx_get(applications, "path"),
                zx_method(zx_get(item, "id"), "slice", zx(4)));
      return zxv_undefined();
    }
    if ((eq(scope, "tree") &&
         zx_truth((zx_truth((zx_truth(state) ? zx_get(state, "branch")
                                             : zxv_undefined()))
                       ? zx_get((zx_truth(state) ? zx_get(state, "branch")
                                                 : zxv_undefined()),
                                "path")
                       : zxv_undefined())))) {
      if (eq(zx_get(item, "id"), "into"))
        zx_call(network("pasteHere"), zx_get(zx_get(state, "branch"), "path"), zxv_undefined());
      else
        zx_call(store("sidebarFolderAction"), zx_get(item, "id"),
                zx_get(state, "branch"));
      if ((!zx_truth(dialogKind())))
        zx_call(navigation("focusFiles"));
      return zxv_undefined();
    }
    if ((eq(scope, "remote") &&
         zx_truth(zx_call(network("remoteCommand"),
                          read(navField("activePane")), zx_get(item, "id")))))
      return zxv_undefined();
    if ((eq(scope, "files") || eq(scope, "remote")))
      contextAction(zx_get(item, "id"), index);
    else
      navigationAction(scope, index, zx_get(item, "id"), zx(zx_number(i) + 1));
  }
  return zxv_undefined();
}

static Value menuOpen(void) {
  return zx_bool(!zxv_equal(read(storeField("context")), zx_null()));
}

static Value closeMenu(void) { return zx_call(store("closeContextMenu")); }

Value ContextMenuPanel(void) {
  Value state = read(storeField("context"));
  Value index =
      ((zxv_equal(state, zx_null())) ? zx(-1) : zx_get(state, "index"));
  Value scope =
      ((zxv_equal(state, zx_null())) ? zx("files") : zx_get(state, "scope"));
  Value standard = (eq(scope, "remote")
                        ? remoteItems()
                        : (eq(scope, "files") ? contextItems(index)
                                              : navigationItems(scope, index)));
  Value items = zx_array();
  Value applications =
      (zx_truth(state) ? zx_get(state, "applications") : zxv_undefined());
  if (zx_truth((zx_truth(applications) ? zx_get(applications, "defaults")
                                       : zxv_undefined())))
    zx_method(items, "push",
              zx_props("id", zx("open"), "label",
                       zx_join(contextText("Open with"), " ",
                               zx_text(zx_get(applications, "defaults")))));
  else if (zx_truth(zx_get(standard, "length")))
    zx_method(items, "push", zx_get(standard, zx(0)));
  Value tab = zx_call(store("currentTab"));
  if ((((eq(scope, "files") &&
         zx_truth(zx_get(zx_get(tab, "entries"), index))) &&
        (!zx_truth(zx_call(store("isTrash"))))) &&
       ((zx_truth(zx_get(tab, "searching")) ||
         zx_truth(zx_call(store("isRecent")))) ||
        (!zxv_equal(zx_call(model("parentPath"),
                            zx_call(store("entryPath"), tab,
                                    zx_get(zx_get(tab, "entries"), index))),
                    zx_get(tab, "cwd"))))))
    zx_method(items, "push",
              zx_props("id", zx("parent"), "label", contextText("Open Item Location")));
  if (((((eq(scope, "files") && (zx_number(index) >= 0)) &&
         zx_truth(
             zx_get(zx_get(zx_call(store("currentTab")), "entries"), index))) &&
        zx_truth(zx_call(
            store("isLauncher"),
            zx_get(zx_get(zx_call(store("currentTab")), "entries"), index)))) &&
       zx_truth(zx_get(zx_call(desktopCapabilitiesFn()), "launcherEditor"))))
    zx_method(
        items, "push",
        zx_props("id", zx("editLauncher"), "label", contextText("Edit Launcher…")));
  if ((eq(scope, "files") && zx_truth(zx_call(store("canRun"), index))))
    zx_method(items, "push",
              zx_props("id", zx("run"), "label", contextText("Run as program…")));
  if (((eq(scope, "files") && (zx_number(index) >= 0)) &&
       zx_truth(zx_call(store("isTrash"))))) {
    zx_method(
        items, "push",
        zx_props("id", zx("restoreShow"), "label", contextText("Restore and Show")));
    zx_method(items, "push",
              zx_props("id", zx("restoreTo"), "label", contextText("Restore to Folder…"),
                       "disabled", read(storeField("busy"))));
  }
  if (((eq(scope, "files") && (!zxv_equal(state, zx_null()))) &&
       zx_truth(zx_get(read(zx_call(zx_import("./actions.c", "actionSignal"))), "length")))) {
    {
      Value entries = zx_call(
          zx_import("./actions.c", "customActionMenu"),
          zx_call(zx_import("./run-action.c", "actionSelection"), index), zx(""));
      for (int j = 0; j < zx_length(entries); j++) {
        Value action = zx_get(entries, j);
        zx_method(items, "push", action);
      }
    }
  }
  if (((eq(scope, "files") && (!zxv_equal(state, zx_null()))) &&
       (!zx_truth(zx_call(store("isTrash")))))) {
    if ((zx_number(index) >= 0))
      zx_method(items, "push",
                zx_props("id", zx("sendTo"), "label", contextText("Send To…")));
    if (zx_truth(zx_get(zx_call(desktopCapabilitiesFn()), "extensions"))) {
      zx_method(
          items, "push",
          zx_props("id", zx("extensions"), "label", contextText("Extension actions…")));
      if ((zx_number(index) >= 0))
        zx_method(
            items, "push",
            zx_props("id", zx("pages"), "label", contextText("Additional properties…")));
    }
  }
  for (int i = 1; (i < zx_length(standard)); i++) {
    Value item = zx_get(standard, zx(i));
    if ((((eq(zx_get(item, "id"), "permanent") &&
           (!zx_truth(read(preferences("showDelete"))))) &&
          (!zx_truth(zx_call(store("isTrash"))))) &&
         zx_truth(zx_call(capabilities("hasTrash")))))
      continue;
    if ((eq(zx_get(item, "id"), "openWith") && zx_truth(applications))) {
      {
        Value entries = zx_get(applications, "alternatives");
        for (int j = 0; j < zx_length(entries); j++) {
          Value app = zx_get(entries, j);
          zx_method(
              items, "push",
              zx_props("id", zx_join("app-", zx_text(zx_get(app, "id"))),
                       "label",
                       zx_join(contextText("Open with"), " ", zx_text(zx_get(app, "name")))));
        }
      }
      zx_set(item, "label", contextText("Open with another application…"));
    }
    Value id = zx_get(item, "id");
    if (zx_truth(zx_get(item, "disabled")) &&
        (eq(id, "tab") || eq(id, "into") || eq(id, "terminal") ||
         (eq(scope, "files") && eq(id, "window"))))
      continue;
    zx_method(items, "push", item);
  }
  Value group =
      (zx_truth(
           (zx_truth(state) ? zx_get(state, "actionGroup") : zxv_undefined()))
           ? (zx_truth(state) ? zx_get(state, "actionGroup") : zxv_undefined())
           : zx(""));
  Value parentGroup = zx_method(
      zx_method(zx_method(group, "split", zx("/")), "slice", zx(0), zx(-1)),
      "join", zx("/"));
  if (zx_truth(group)) {
    zx_set(items, "length", zx(0));
    zx_method(
        items, "push",
        zx_props("id", zx("back"), "label",
                 zx_join("‹  ", zx_text(zx_call(model("baseName"), group))),
                 "group", parentGroup));
    {
      Value entries = zx_call(
          zx_import("./actions.c", "customActionMenu"),
          zx_call(zx_import("./run-action.c", "actionSelection"), index), group);
      for (int j = 0; j < zx_length(entries); j++) {
        Value action = zx_get(entries, j);
        zx_method(items, "push", action);
      }
    }
  }
  Value screen = zxv_viewport();
  double width = fmin(252, fmax(1, zx_number(zx_get(screen, "width")) - 12));
  double height = fmin(10 + 27 * zx_length(items),
                       fmax(1, zx_number(zx_get(screen, "height")) - 12));
  Value position =
      zx_bind(menuPosition, zx_props("state", state, "screen", screen, "width",
                                     width, "height", height));
  Value changeGroup = zx_bind(switchGroup, zx_props("state", state));
  Value body = zx_array();
  for (int i = 0; (i < zx_length(items)); i++) {
    Value item = zx_get(items, zx(i));
    Value icon =
        (zx_truth(zx_get(item, "icon"))
             ? zx_call(artwork("sidebarImage"), zx_get(item, "icon"), zx(16))
             : zxv_undefined());
    zx_method(
        body, "push",
        zx_element(
            "button",
            zx_props(
                "id", zx_join("explorer-context-item-", zx_text(i)), "title",
                (zx_truth(zx_get(item, "description"))
                     ? zx_get(item, "description")
                     : zx("")),
                "autoFocus", zx_bool(zxv_equal(zx(i), zx(0))), "disabled",
                zx_bool(zxv_equal(zx_get(item, "disabled"), zx_bool(1))),
                "role", zx("menuitem"), "className", zx("explorer-menu-item"),
                "onKeyDown",
                zx_bind(menuKey,
                        zx_props("group", group, "changeGroup", changeGroup,
                                 "parentGroup", parentGroup, "item", item,
                                 "items", items, "i", zx(i))),
                "onClick",
                zx_bind(selectMenuItem,
                        zx_props("item", item, "changeGroup", changeGroup,
                                 "applications", applications, "scope", scope,
                                 "state", state, "index", index, "i", zx(i)))),
            zx_list(((!zxv_equal(icon, zxv_undefined()))
                         ? zx_element("img",
                                      zx_props("className",
                                               zx("explorer-action-icon"),
                                               "src", icon, "alt", zx("")),
                                      zx_array())
                         : zx_null()),
                    zx_get(item, "label"))));
  }
  return zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_popover"),
      zx_props(
          "id", zx("explorer-context"), "position", position, "open",
          zx(menuOpen), "onClose", zx(closeMenu), "width", width, "className",
          zx("explorer-menu"), "children",
          zx_list(zx_element(
              "div",
              zx_props(
                  "className", zx("explorer-context-list"), "style",
                  zx_join(zx_text(zx_join(
                              zx_text(zx_join(
                                  zx_text(zx_join("width:", zx_text(width))),
                                  "px;max-height:")),
                              zx_text(height))),
                          "px;"),
                  "role", zx("menu"), "aria-label",
                  (eq(scope, "files") ? contextText("File actions") : contextText("Navigation"))),
              zx_list(body)))));
}
