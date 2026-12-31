#include "desktop-client.h"
#include "state-access.h"
#include <math.h>
#include <zx.h>
#define store(name) zx_import("./store-core.c", name)
#define network(name) zx_import("./network-core.c", name)
#define navigation(name) zx_import("./navigation.c", name)
#define imageState(key) zx_call(artwork("artworkValue"), key)
#define artwork(name) zx_import("./artwork.c", name)
#define model(name) zx_import("./model.c", name)
#define preferences(name)                                                      \
  zx_call(zx_import("./preferences-state.c", "preferenceValue"), name)
#define capabilities(name) zx_import("./capabilities.c", name)
#define read(signal) zx_get(signal, "value")
#define eq(value, text) zxv_equal(value, zx(text))
#define gtk(name) zx_import("ziran/gtk3/view.c", name)

#define dialogState() read(storeField("dialog"))
#define dialogKind() zx_get(dialogState(), "kind")

static Value ImagePreview(void);

static Value zoom(Value delta) {
  Value scale = zx_call(gtk("gtk_adjustment_new"),
                        read(imageState("previewScale")), 25, 400, 25, 25, 0);
  zx_call(gtk("gtk_adjustment_set_value"), scale,
          zx_number(zx_call(gtk("gtk_adjustment_get_value"), scale)) +
              zx_number(delta));
  return zx_call(gtk("gtk_adjustment_get_value"), scale);
}

static Value updated(Value source, Value key, Value value) {
  Value keys = zxv_keys(source), next = zx_object();
  for (int i = 0; i < zx_length(keys); i++) {
    Value k = zx_get(keys, i);
    zx_set(next, k, zx_get(source, k));
  }
  zx_set(next, key, value);
  return next;
}

// Restore focus even when an operation removes the original row.
static Value dismissDialog(void) {
  zx_call(store("closeDialog"));
  zx_call(navigation("focusFiles"));
  return zxv_undefined();
}
static Value submitPrompt(void) {
  if ((!zx_truth(zx_call(network("submitRemotePrompt"),
                         read(navField("activePane"))))))
    zx_call(store("commitPrompt"), read(storeField("promptValue")));
  if (eq(dialogKind(), ""))
    zx_call(navigation("focusFiles"));
  return zxv_undefined();
}
static Value dialogTitle(void) {
  Value current = dialogState();
  if (eq(zx_get(current, "kind"), "remoteName"))
    return zx_get(current, "title");
  if (eq(zx_get(current, "kind"), "location")) {
    return zx("Enter location");
  }
  if (eq(zx_get(current, "kind"), "folder")) {
    return ((zx_truth(zx_get(current, "text")) &&
             (!zxv_equal(zx_get(current, "text"),
                         zx_get(zx_call(store("currentTab")), "cwd"))))
                ? zx_join("New folder in ", zx_text(zx_get(current, "text")))
                : zx("New folder"));
  }
  if (eq(zx_get(current, "kind"), "restoreTo"))
    return zx("Restore to folder");
  if (eq(zx_get(current, "kind"), "changeGroup"))
    return zx("Change group");
  if (eq(zx_get(current, "kind"), "permissions"))
    return zx("Change permissions");
  if (eq(zx_get(current, "kind"), "conflict"))
    return zx("File conflict");
  if (eq(zx_get(current, "kind"), "document"))
    return zx("Create document");
  if (eq(zx_get(current, "kind"), "file")) {
    return zx("New file");
  }
  if (eq(zx_get(current, "kind"), "rename")) {
    return (
        (zx_number(zx_get(zx_get(current, "names"), "length")) > 1)
            ? zx_join(zx_text(zx_join(
                          "Rename ",
                          zx_text(zx_get(zx_get(current, "names"), "length")))),
                      " items")
            : zx("Rename"));
  }
  if (eq(zx_get(current, "kind"), "search")) {
    return zx("Search files");
  }
  if (eq(zx_get(current, "kind"), "pattern")) {
    return zx("Select by pattern");
  }
  if (eq(zx_get(current, "kind"), "bookmarkRename")) {
    return zx("Rename bookmark");
  }
  return zx("");
}

static Value toggleBit(Value bit) {
  return zx_call(store("togglePermission"), bit);
}

// GTK owns the toggle state. The permission draft also distinguishes mixed
// bits.
static Value permissionButton(Value owner, Value label, int mask,
                              int disabled) {
  Value button = zx_call(gtk("gtk_toggle_button_new_with_label"), label);
  zx_call(gtk("gtk_toggle_button_set_active"), button,
          zx_call(store("permissionSet"), mask));
  Value active = zx_call(gtk("gtk_toggle_button_get_active"), button);
  int mixed = zx_truth(zx_call(store("permissionMixed"), mask));
  Value caption = zx_call(gtk("gtk_button_get_label"), button);
  return zx_element(
      "button",
      zx_props("disabled", zx_bool(disabled), "aria-pressed", active,
               "aria-label",
               zx_join(owner, " ", caption, mixed ? ", mixed" : ""), "onClick",
               zx_bind(toggleBit, mask)),
      zx_list(mixed              ? "− "
              : zx_truth(active) ? "✓ "
                                 : "",
              caption));
}

static Value toggleRecursive(void) {
  zx_set(storeField("recursivePermissions"), "value",
         zx_bool(!zx_truth(read(storeField("recursivePermissions")))));
  return zxv_undefined();
}

static Value setChildMode(Value value) {
  zx_set(storeField("childMode"), "value", value);
  return zxv_undefined();
}

static Value PermissionControls(void) {
  Value rows = zx_array();
  if (eq(dialogKind(), "permissions")) {
    Value labels = zx_list("Owner", "Group", "Others");
    Value actions = zx_list("Read", "Write", "Execute");
    int disabled = zx_truth(read(storeField("permissionAction"))) ||
                   (!zx_truth(zx_call(store("mixedPermissions"))) &&
                    zx_length(read(storeField("promptValue"))) != 3);
    for (int i = 0; i < 3; i++) {
      Value buttons = zx_array();
      for (int j = 0; j < 3; j++) {
        int mask = 1 << (8 - i * 3 - j);
        zx_method(buttons, "push",
                  permissionButton(zx_get(labels, i), zx_get(actions, j), mask,
                                   disabled));
      }
      zx_method(rows, "push",
                zx_element("div",
                           zx_props("className", zx("explorer-preview-tools")),
                           zx_list(zx_element("span", zx_object(),
                                              zx_list(zx_get(labels, i))),
                                   buttons)));
    }
  }
  return zx_element(
      "div", zx_props("when", zx_bool(eq(dialogKind(), "permissions"))),
      zx_list(
          rows,
          zx_element(
              "button",
              zx_props(
                  "when",
                  zx_bool(!(!zx_truth(zx_call(store("permissionShortcut"))))),
                  "aria-pressed",
                  zx_bool(!(!zx_truth(read(storeField("permissionAction"))))),
                  "onClick", store("adjustPermissions")),
              zx_list(
                  (zx_truth(read(storeField("permissionAction"))) ? zx("✓ ")
                                                                  : zx("")),
                  ((eq(zx_call(store("permissionShortcut")), "correct"))
                       ? zx("Correct folder permissions")
                       : ((eq(zx_call(store("permissionShortcut")), "allow"))
                              ? zx("Allow everyone to run as a program")
                              : zx("Remove execute permission for "
                                   "everyone"))))),
          zx_element(
              "button",
              zx_props(
                  "when",
                  zx_bool(
                      ((!(!zx_truth(zx_get(dialogState(), "foldersOnly")))) &&
                       (!zx_truth(read(storeField("permissionAction"))))) &&
                      (!zx_truth(zx_call(store("mixedPermissions"))))),
                  "aria-pressed", read(storeField("recursivePermissions")),
                  "onClick", zx(toggleRecursive)),
              zx_list((zx_truth(read(storeField("recursivePermissions")))
                           ? zx("✓ ")
                           : zx("")),
                      "Apply to contents including hidden files")),
          zx_element(
              "div",
              zx_props(
                  "when",
                  zx_bool(
                      ((!(!zx_truth(zx_get(dialogState(), "foldersOnly")))) &&
                       zx_truth(read(storeField("recursivePermissions")))) &&
                      (!zx_truth(zx_call(store("mixedPermissions")))))),
              zx_list(
                  zx_element("p",
                             zx_props("className", zx("explorer-modal-line")),
                             zx_list("File mode for all enclosed files")),
                  zx_element("input",
                             zx_props("aria-label",
                                      zx("Enclosed file permissions"), "value",
                                      read(storeField("childMode")), "onInput",
                                      zx(setChildMode)),
                             zx_array())))));
}

// Pattern flags belong to this prompt. Search flags are preferences.
static Value caseEnabled(void) {
  return (eq(dialogKind(), "pattern")
              ? zx_bool(!(!zx_truth(zx_get(dialogState(), "patternCase"))))
              : read(storeField("matchCase")));
}

static Value accentsEnabled(void) {
  return (eq(dialogKind(), "pattern")
              ? zx_bool(!(!zx_truth(zx_get(dialogState(), "patternAccents"))))
              : read(storeField("matchAccents")));
}

static Value promptOpen(void) { return zx_bool(!eq(dialogTitle(), "")); }

static Value promptWidth(void) {
  return ((eq(dialogKind(), "conflict") || eq(dialogKind(), "permissions"))
              ? zx(490)
              : zx(380));
}

static Value editPrompt(Value value) {
  if (eq(dialogKind(), "permissions"))
    zx_call(store("resetPermissionChanges"));
  zx_set(storeField("promptValue"), "value", value);
  return zxv_undefined();
}
static Value promptKey(Value event) {
  if (eq(zx_get(event, "key"), "Enter")) {
    submitPrompt();
    return zx_bool(1);
  }
  return zx_bool(0);
}
static Value toggleSubfolders(void) {
  zx_call(store("toggleSearchSubfolders"));
  zxv_focus(zx("explorer-dialog-input"));
  return zxv_undefined();
}

static Value searchCatfish(void) {
  return zx_call(store("searchWithCatfish"), read(storeField("promptValue")));
}

static Value toggleCase(void) {
  if (eq(dialogKind(), "pattern"))
    zx_set(storeField("dialog"), "value",
           updated(dialogState(), zx("patternCase"),
                   zx_bool(!zx_truth(caseEnabled()))));
  else
    zx_set(storeField("matchCase"), "value",
           zx_bool(!zx_truth(read(storeField("matchCase")))));
  zxv_focus(zx("explorer-dialog-input"));
  return zxv_undefined();
}
static Value toggleAccents(void) {
  if (eq(dialogKind(), "pattern"))
    zx_set(storeField("dialog"), "value",
           updated(dialogState(), zx("patternAccents"),
                   zx_bool(!zx_truth(accentsEnabled()))));
  else
    zx_set(storeField("matchAccents"), "value",
           zx_bool(!zx_truth(read(storeField("matchAccents")))));
  zxv_focus(zx("explorer-dialog-input"));
  return zxv_undefined();
}
static Value selectGroup(Value data) {
  Value option = zx_get(data, "option");
  {
    zx_set(storeField("promptValue"), "value",
           (zx_truth(zx_get(option, "name"))
                ? zx_get(option, "name")
                : zx_join("", zx_text(zx_get(option, "gid")))));
    zxv_focus(zx("explorer-dialog-input"));
  }
  return zxv_undefined();
}

static Value groupChoice(Value option) {
  return zx_element(
      "button",
      zx_props("aria-pressed",
               zx_bool(zxv_equal(
                   read(storeField("promptValue")),
                   (zx_truth(zx_get(option, "name"))
                        ? zx_get(option, "name")
                        : zx_join("", zx_text(zx_get(option, "gid")))))),
               "onClick", zx_bind(selectGroup, zx_props("option", option))),
      zx_list((zx_truth(zx_get(option, "name"))
                   ? zx_join(zx_text(zx_join(
                                 zx_text(zx_join(
                                     zx_text(zx_get(option, "name")), " (")),
                                 zx_text(zx_get(option, "gid")))),
                             ")")
                   : zx_join("", zx_text(zx_get(option, "gid"))))));
}

static Value modalLine(Value line) {
  return zx_element("p", zx_props("className", zx("explorer-modal-line")),
                    zx_list(line));
}

static Value mergeOne(void) {
  zx_call(store("mergeConflict"));
  if ((!zx_truth(dialogKind())))
    zx_call(navigation("focusFiles"));
  return zxv_undefined();
}
static Value mergeAll(void) {
  zx_call(store("mergeConflict"), zx_bool(1));
  if ((!zx_truth(dialogKind())))
    zx_call(navigation("focusFiles"));
  return zxv_undefined();
}
static Value replaceOne(void) {
  zx_call(store("replaceConflict"), zx_bool(0));
  if ((!zx_truth(dialogKind())))
    zx_call(navigation("focusFiles"));
  return zxv_undefined();
}
static Value replaceAll(void) {
  zx_call(store("replaceConflict"), zx_bool(1));
  if ((!zx_truth(dialogKind())))
    zx_call(navigation("focusFiles"));
  return zxv_undefined();
}
static Value skipAll(void) {
  zx_call(store("applyConflicts"), zx_bool(0));
  if ((!zx_truth(dialogKind())))
    zx_call(navigation("focusFiles"));
  return zxv_undefined();
}
static Value keepAll(void) {
  zx_call(store("applyConflicts"), zx_bool(1));
  if ((!zx_truth(dialogKind())))
    zx_call(navigation("focusFiles"));
  return zxv_undefined();
}

static Value renameLine(Value line) {
  return zx_element("div", zx_props("className", zx("explorer-modal-line")),
                    zx_list(line));
}

static Value skipOne(void) {
  zx_call(store("skipConflict"));
  if (eq(dialogKind(), ""))
    zx_call(navigation("focusFiles"));
  return zxv_undefined();
}

static Value PromptDialog(void) {
  Value content = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
      zx_props(
          "children",
          zx_list(
              zx_element("h2",
                         zx_props("className", zx("explorer-modal-title")),
                         zx_list(dialogTitle())),
              zx_element("p",
                         zx_props("className", zx("explorer-modal-line"),
                                  "when",
                                  zx_bool(eq(dialogKind(), "permissions"))),
                         zx_list((eq(dialogKind(), "permissions")
                                      ? zx_get(dialogState(), "text")
                                      : zx("")))),
              zx_element(
                  "p",
                  zx_props("className", zx("explorer-modal-line"), "when",
                           zx_bool(eq(dialogKind(), "conflict"))),
                  zx_list((eq(dialogKind(), "conflict")
                               ? zx_join("Already in use: ",
                                         zx_text(zx_get(dialogState(), "text")))
                               : zx("")))),
              zx_element(
                  "input",
                  zx_props("id", zx("explorer-dialog-input"), "textSelection",
                           zx_get(dialogState(), "textSelection"), "aria-label",
                           dialogTitle(), "disabled",
                           zx_bool(eq(dialogKind(), "permissions") &&
                                   (!(!zx_truth(
                                       read(storeField("permissionAction")))))),
                           "autoFocus", zx_bool(1), "value",
                           read(storeField("promptValue")), "onInput",
                           zx(editPrompt), "onKeyDown", zx(promptKey)),
                  zx_array()),
              zx_element(
                  "div",
                  zx_props("className", zx("explorer-action-options"), "when",
                           zx_bool(eq(dialogKind(), "search") ||
                                   eq(dialogKind(), "pattern"))),
                  zx_list(
                      zx_element(
                          "button",
                          zx_props(
                              "when",
                              zx_bool(eq(dialogKind(), "search") &&
                                      (!zx_truth(zx_call(store("isRecent"))))),
                              "aria-pressed",
                              zx_call(store("searchSubfolders")), "onClick",
                              zx(toggleSubfolders)),
                          zx_list((zx_truth(zx_call(store("searchSubfolders")))
                                       ? zx("✓ ")
                                       : zx("")),
                                  "Include subfolders")),
                      zx_element(
                          "button",
                          zx_props("when",
                                   zx_bool(eq(dialogKind(), "search") &&
                                           zx_truth(zx_call(
                                               store("canSearchWithCatfish")))),
                                   "onClick", zx(searchCatfish)),
                          zx_list("Search with Catfish…")),
                      zx_element(
                          "button",
                          zx_props("aria-pressed", caseEnabled(), "onClick",
                                   zx(toggleCase)),
                          zx_list((zx_truth(caseEnabled()) ? zx("✓ ") : zx("")),
                                  "Match case")),
                      zx_element("button",
                                 zx_props("aria-pressed", accentsEnabled(),
                                          "onClick", zx(toggleAccents)),
                                 zx_list((zx_truth(accentsEnabled()) ? zx("✓ ")
                                                                     : zx("")),
                                         "Match diacritics")))),
              zx_element("p",
                         zx_props("className", zx("explorer-modal-line"),
                                  "when",
                                  zx_bool(eq(dialogKind(), "permissions"))),
                         zx_list(zx_call(store("permissionPreview")))),
              PermissionControls(),
              (eq(dialogKind(), "changeGroup")
                   ? zx_element(
                         "div",
                         zx_object(),
                         zx_list(
                             zx_element(
                                 "p",
                                 zx_props("className",
                                          zx("explorer-modal-line")),
                                 zx_list(zx_get(dialogState(), "text"))),
                             zx_element(
                                 "p",
                                 zx_props("className",
                                          zx("explorer-modal-note")),
                                 zx_list("Choose a group or enter its ID. Undo "
                                         "requires permission to restore the "
                                         "previous group.")),
                             zx_element(
                                 "div",
                                 zx_props(
                                     "style",
                                     zx("height:180px;overflow:auto;display:"
                                        "flex;flex-direction:column")),
                                 zx_list(
                                     zx_method(read(storeField("groupChoices")),
                                               "map", zx(groupChoice))))))
                   : zx_null()),
              zx_element(
                  "p",
                  zx_props("className", zx("explorer-modal-note"), "when",
                           zx_bool(eq(dialogKind(), "permissions"))),
                  zx_list(
                      ((zx_truth(zx_get(dialogState(), "remoteItems")) &&
                        zx_truth(read(storeField("recursivePermissions"))))
                           ? zx("Symbolic links are skipped. ")
                           : zx("")),
                      (zx_truth(zx_call(store("mixedPermissions")))
                           ? zx("Toggle a permission to grant or remove it for "
                                "everyone selected. Enter a three-digit mode "
                                "to set all permissions.")
                           : ((eq(read(storeField("permissionAction")),
                                  "correct"))
                                  ? zx("Restore owner read and entry. Group "
                                       "and others may enter only if they can "
                                       "read. Contents stay unchanged.")
                                  : zx("Manual modes apply to all selected "
                                       "items. Removing read access can "
                                       "prevent reopening an item."))))),
              (eq(dialogKind(), "conflict")
                   ? zx_method(zx_get(dialogState(), "lines"), "map",
                               zx(modalLine))
                   : zxv_undefined()),
              zx_element(
                  "div",
                  zx_props(
                      "className", zx("explorer-preview-tools"), "when",
                      zx_bool((!(!zx_truth(
                                  zx_get(dialogState(), "replacement")))) ||
                              (!(!zx_truth(zx_get(dialogState(), "merge")))))),
                  zx_list(
                      zx_element("button",
                                 zx_props("when",
                                          zx_bool(!(!zx_truth(
                                              zx_get(dialogState(), "merge")))),
                                          "onClick", zx(mergeOne)),
                                 zx_list("Merge folders")),
                      zx_element("button",
                                 zx_props("when",
                                          zx_bool(!(!zx_truth(
                                              zx_get(dialogState(), "merge")))),
                                          "onClick", zx(mergeAll)),
                                 zx_list("Merge all folders")),
                      zx_element("button",
                                 zx_props("when",
                                          zx_bool(!(!zx_truth(zx_get(
                                              dialogState(), "replacement")))),
                                          "onClick", zx(replaceOne)),
                                 zx_list("Replace")),
                      zx_element(
                          "button",
                          zx_props(
                              "when",
                              zx_bool((!(!zx_truth(zx_get(
                                          dialogState(), "replacement")))) &&
                                      (zx_number(zx_get(dialogState(),
                                                        "index")) > 1)),
                              "onClick", zx(replaceAll)),
                          zx_list("Replace all files")))),
              zx_element(
                  "div",
                  zx_props(
                      "className", zx("explorer-preview-tools"), "when",
                      zx_bool(eq(dialogKind(), "conflict") &&
                              (zx_number(zx_get(dialogState(), "index")) > 1))),
                  zx_list(zx_element("button",
                                     zx_props("className", zx("mui-outlined"),
                                              "onClick", zx(skipAll)),
                                     zx_list("Skip all")),
                          zx_element("button",
                                     zx_props("className", zx("mui-outlined"),
                                              "disabled",
                                              zx_bool(!zx_truth(zx_get(
                                                  dialogState(), "value"))),
                                              "onClick", zx(keepAll)),
                                     zx_list("Keep both for all")))),
              zx_method(zx_call(store("renamePreview")), "map", zx(renameLine)),
              zx_element(
                  "div",
                  zx_props("className", zx("explorer-modal-note"), "when",
                           zx_bool(!zxv_equal(zx_get(dialogState(), "note"),
                                              zx("")))),
                  zx_list(zx_get(dialogState(), "note"))))));
  Value buttons = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_actions"),
      zx_props(
          "children",
          zx_list(
              zx_element("button",
                         zx_props("className", zx("mui-outlined"), "onClick",
                                  zx(dismissDialog)),
                         zx_list("Cancel")),
              zx_element("button",
                         zx_props("className", zx("mui-outlined"), "when",
                                  zx_bool(eq(dialogKind(), "conflict")),
                                  "onClick", zx(skipOne)),
                         zx_list("Skip")),
              zx_element("button",
                         zx_props("className", zx("mui-filled"), "onClick",
                                  zx(submitPrompt)),
                         zx_list((eq(dialogKind(), "conflict") ? zx("Keep both")
                                                               : zx("OK")))))));
  return zx_call(zx_import("ziran/ui/surfaces.c", "ui_dialog"),
                 zx_props("id", zx("explorer-dialog"), "open", zx(promptOpen),
                          "label", zx(dialogTitle), "width", zx(promptWidth),
                          "onCancel", zx(dismissDialog), "children",
                          zx_list(content, buttons)));
}

static Value isOpen(void) { return zx_bool(1); }

static Value deleteTitle(Value data) {
  Value current = zx_get(data, "current");
  return (eq(zx_get(current, "title"), "") ? zx("Delete permanently?")
                                           : zx_get(current, "title"));
}

static Value deleteWidth(void) { return zx(420); }

static Value acceptDelete(Value data) {
  Value current = zx_get(data, "current");
  Value names = zx_get(data, "names");
  {
    dismissDialog();
    if (zx_truth(zx_get(current, "confirmDownloads")))
      zx_method(current, "confirmDownloads");
    else if (zx_truth(zx_get(current, "remoteItems")))
      zx_call(network("deleteRemoteItems"), zx_get(current, "remoteItems"),
              zx_get(current, "toTrash"));
    else
      zx_call(store("confirmDelete"), names);
  }
  return zxv_undefined();
}
static Value DeleteDialog(void) {
  Value current = dialogState();
  Value names =
      (eq(zx_get(current, "kind"), "delete") ? zx_get(current, "names")
                                             : zx_array());
  Value lines = zx_array();
  Value shown = ((zx_length(names) < 8) ? zx_get(names, "length") : zx(8));
  for (int i = 0; (i < zx_number(shown)); i++) {
    zx_method(lines, "push",
              zx_element("p", zx_props("className", zx("explorer-modal-line")),
                         zx_list(zx_get(names, zx(i)))));
  }
  Value rest = zx(zx_length(names) - zx_number(shown));
  return zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog"),
      zx_props(
          "id", zx("explorer-delete"), "open", zx(isOpen), "label",
          zx_bind(deleteTitle, zx_props("current", current)), "width",
          zx(deleteWidth), "onCancel", zx(dismissDialog), "children",
          zx_list(
              zx_element("h2",
                         zx_props("className", zx("explorer-modal-title")),
                         zx_list((eq(zx_get(current, "title"), "")
                                      ? zx("Delete permanently?")
                                      : zx_get(current, "title")))),
              zx_element(
                  "p", zx_props("className", zx("explorer-modal-line")),
                  zx_list(
                      (zx_truth(zx_get(current, "toTrash"))
                           ? (zx_truth(zx_get(current, "remoteItems"))
                                  ? zx("The server manages recovery of these "
                                       "items.")
                                  : zx("You can restore these items from "
                                       "Trash."))
                           : (zx_truth(zx_get(current, "confirmDownloads"))
                                  ? zx("This permanently deletes the local "
                                       "copies. The server originals stay in "
                                       "place.")
                                  : zx("These items will be permanently "
                                       "removed. This cannot be undone."))))),
              lines,
              zx_element("p",
                         zx_props("className", zx("explorer-modal-line"),
                                  "when", zx_bool(zx_number(rest) > 0)),
                         zx_list(zx_join("and ", zx_text(rest), " more"))),
              zx_element(
                  "div", zx_props("className", zx("explorer-dialog-actions")),
                  zx_list(zx_element("button",
                                     zx_props("className", zx("mui-outlined"),
                                              "autoFocus", zx_bool(1),
                                              "onClick", zx(dismissDialog)),
                                     zx_list("Cancel")),
                          zx_element(
                              "button",
                              zx_props("className",
                                       (zx_truth(zx_get(current, "toTrash"))
                                            ? zx("mui-filled")
                                            : zx("mui-filled mui-error")),
                                       "onClick",
                                       zx_bind(acceptDelete,
                                               zx_props("current", current,
                                                        "names", names))),
                              zx_list((zx_truth(zx_get(current, "toTrash"))
                                           ? zx("Move to Trash")
                                           : zx("Delete permanently")))))))));
}
static Value renameFromProperties(void) {
  Value current = dialogState();
  Value entry = zx_get(current, "renameItem");
  Value name = read(storeField("promptValue"));
  if (((!zx_truth(entry)) || (zxv_equal(zx_get(entry, "name"), name))))
    return zxv_undefined();
  Value remote = (zx_truth(zx_get(current, "remoteItems"))
                      ? zx_get(zx_get(current, "remoteItems"), zx(0))
                      : zxv_undefined());
  if (zx_truth(remote)) {
    if (zx_truth(zx_call(network("renameRemote"), remote, name)))
      zx_call(store("closeDialog"));
    else
      zx_set(storeField("propertyError"), "value", read(storeField("error")));
  } else if (zx_truth(zx_get(entry, "path"))) {
    zx_set(storeField("propertyError"), "value",
           zx_call(store("submitRenameNames"), zx_list(entry),
                   zx_list(zx_get(entry, "path")), zx_list(name)));
  }
  if ((!zx_truth(dialogKind())))
    zx_call(navigation("focusFiles"));
  else
    zxv_focus(zx("explorer-property-name"));
  return zxv_undefined();
}
static Value VolumeUsage(Value props) {
  Value volume = zx_get(props, "volume");
  if (!zx_truth(volume))
    return zx_null();
  double size = zx_number(zx_get(volume, "size")),
         freeBytes = zx_number(zx_get(volume, "free"));
  if (size <= 0)
    return zx_null();
  // Thunar truncates the progress bar and rounds its text to the nearest
  // whole percent. Match printf's even rounding at exact half percentages.
  double used = fmax(0, size - freeBytes), percent = used * 100 / size;
  int barPercent = (int)floor(percent);
  double fraction = percent - barPercent;
  int share = barPercent +
              (fraction > 0.5 || (fraction == 0.5 && (barPercent & 1)));
  Value capacity = zx_join("Capacity: ", zx_call(model("formatSize"), size));
  Value usage =
      zx_join("Usage: ", zx_call(model("formatSize"), used), " used (",
              zx_text(share), "%)  |  ", zx_call(model("formatSize"), freeBytes),
              " free (", zx_text(100 - share), "%)");
  Value part = zx_element("div",
                          zx_props("className", "explorer-usage-part", "style",
                                   zx_join("width:", zx_text(barPercent), "%")),
                          zx_array());
  Value bar = zx_element(
      "div", zx_props("className", "explorer-usage", "aria-hidden", "true"),
      zx_list(part));
  return zx_element("div", zx_object(),
                    zx_list(modalLine(capacity), modalLine(usage), bar));
}

static Value editProperty(Value value) {
  zx_set(storeField("propertyError"), "value", zx(""));
  zx_set(storeField("promptValue"), "value", value);
  return zxv_undefined();
}
static Value propertyKey(Value event) {
  if ((!eq(zx_get(event, "key"), "Enter")))
    return zx_bool(0);
  renameFromProperties();
  return zx_bool(1);
}

static Value previousPage(Value data) {
  Value current = zx_get(data, "current");
  return zx_call(store("propertyPage"),
                 zx(zx_number(zx_get(current, "index")) -
                    zx_number(storeField("propertyPageSize"))));
}

static Value nextPage(Value data) {
  Value current = zx_get(data, "current");
  return zx_call(store("propertyPage"),
                 zx(zx_number(zx_get(current, "index")) +
                    zx_number(storeField("propertyPageSize"))));
}

static Value currentTitle(Value data) {
  Value current = zx_get(data, "current");
  return zx_get(current, "title");
}

static Value infoWidth(void) { return zx(520); }

static Value editMarks(Value data) {
  Value items = zx_get(data, "items");
  {
    zx_call(store("closeDialog"));
    zx_call(zx_import("./marks-controller.c", "openMarks"), items);
  }
  return zxv_undefined();
}
static Value showPropertyPages(Value data) {
  Value items = zx_get(data, "items");
  {
    zx_call(store("closeDialog"));
    zx_call(zx_import("./extensions.c", "showExtensions"), zx("propertyPages"),
            items);
  }
  return zxv_undefined();
}
static Value changePermissions(Value data) {
  Value remote = zx_get(data, "remote");
  Value items = zx_get(data, "items");
  {
    zx_call(store("closeDialog"));
    if (zx_truth(remote))
      zx_call(network("editServerPermissions"), remote);
    else
      zx_call(store("editPermissions"), items);
  }
  return zxv_undefined();
}
static Value changeGroupOwner(Value data) {
  Value items = zx_get(data, "items");
  {
    zx_call(store("closeDialog"));
    zx_call(store("editGroup"), items);
  }
  return zxv_undefined();
}
static Value changeApplication(Value data) {
  Value remote = zx_get(data, "remote");
  Value items = zx_get(data, "items");
  {
    zx_call(store("closeDialog"));
    if (zx_truth(remote))
      zx_call(network("chooseRemoteApplication"), remote, zx_bool(1));
    else
      zx_call(store("openWith"), zx_bool(1), zx_get(items, zx(0)));
    if ((!zx_truth(dialogKind())))
      zx_call(navigation("focusFiles"));
  }
  return zxv_undefined();
}
static void togglePropertyApps(void) {
  Value current = dialogState();
  zx_set(storeField("dialog"), "value",
         updated(current, zx("showHandlers"),
                 zx_bool(!zx_truth(zx_get(current, "showHandlers")))));
}

static void selectPropertyApp(Value choice) {
  zx_call(store("choosePropertyHandler"), choice);
}

static Value propertyApplications(Value current, Value label, Value editing) {
  Value apps = zx_get(current, "propertyHandlers"),
        handlers = zx_get(apps, "handlers");
  int expanded = zx_truth(zx_get(current, "showHandlers"));
  Value choices = zx_list(
      zx_element("button",
                 zx_props("aria-expanded", zx_bool(expanded), "disabled",
                          editing, "onClick", zx(togglePropertyApps)),
                 zx_list(label, expanded ? " ▴" : " ▾")));
  if (expanded) {
    for (int i = 0; i < zx_length(handlers); i++) {
      Value app = zx_get(handlers, i);
      if (zxv_equal(zx_get(app, "id"), zx_get(apps, "defaultHandler")))
        continue;
      Value choice = zx_props("apps", apps, "index", i);
      zx_method(choices, "push",
                zx_element("button",
                           zx_props("disabled", editing, "onClick",
                                    zx_bind(selectPropertyApp, choice)),
                           zx_list(zx_get(app, "name"))));
    }
  }
  return zx_element("div", zx_props("className", "explorer-property-handlers"),
                    choices);
}

static Value InfoDialog(void) {
  Value current = dialogState();
  Value items = (zx_truth(zx_get(current, "propertyItems"))
                     ? zx_get(current, "propertyItems")
                     : zx_array());
  Value remote = zx_get(current, "remoteItems");
  Value document =
      (zx_truth(remote)
           ? zx_bool(((zxv_equal(zx_get(remote, "length"), zx(1))) &&
                      zx_truth(zx_get(zx_get(remote, zx(0)), "file"))) &&
                     (!zx_truth(zx_get(zx_get(remote, zx(0)), "link"))))
           : zx_bool((zxv_equal(zx_get(items, "length"), zx(1))) &&
                     (zxv_equal(zx_get(zx_get(items, zx(0)), "kind"),
                                zx("file")))));
  Value lines = (eq(zx_get(current, "kind"), "info") ? zx_get(current, "lines")
                                                     : zx_array());
  Value body = zx_array();
  Value editing =
      zx_bool((!(!zx_truth(zx_get(current, "renameItem")))) &&
              (!zxv_equal(zx_get(zx_get(current, "renameItem"), "name"),
                          read(storeField("promptValue")))));
  if (zx_truth(zx_get(current, "renameItem"))) {
    zx_method(
        body, "push",
        zx_element(
            "div", zx_props("className", zx("explorer-property-row")),
            zx_list(zx_element("span", zx_object(), zx_list("Name")),
                    zx_element(
                        "input",
                        zx_props(
                            "id", zx("explorer-property-name"), "aria-label",
                            zx("Name"), "autoFocus", zx_bool(1),
                            "textSelection", zx_get(current, "textSelection"),
                            "value", read(storeField("promptValue")), "onInput",
                            zx(editProperty), "onKeyDown", zx(propertyKey)),
                        zx_array()),
                    zx_element("button",
                               zx_props("disabled", zx_bool(!zx_truth(editing)),
                                        "onClick", zx(renameFromProperties)),
                               zx_list("Rename")))));
    if (zx_truth(read(storeField("propertyError"))))
      zx_method(body, "push",
                zx_element("p",
                           zx_props("className", zx("explorer-modal-line")),
                           zx_list(read(storeField("propertyError")))));
  }
  Value apps = zx_get(current, "propertyHandlers");
  for (int i = 0; i < zx_length(lines); i++) {
    Value line = zx_get(lines, i);
    zx_method(body, "push",
              zx_truth(apps) && zxv_equal(zx_get(apps, "defaultLine"), zx(i))
                  ? propertyApplications(current, line, editing)
                  : modalLine(line));
  }
  if (zx_truth(zx_get(current, "volumePath")))
    zx_method(body, "push",
              VolumeUsage(zx_props("volume",
                                   zx_call(zx_import("./devices.c", "volumeAt"),
                                           zx_get(current, "volumePath")))));
  else if (((eq(zx_get(current, "kind"), "info") &&
             (zxv_equal((zx_truth(remote) ? zx_get(remote, "length")
                                          : zxv_undefined()),
                        zx(1)))) &&
            zx_truth(zx_get(zx_get(remote, zx(0)), "browse"))))
    zx_method(
        body, "push",
        VolumeUsage(zx_props(
            "volume", zx_call(network("serverSpace"),
                              zx_get(zx_call(store("currentTab")), "cwd")))));
  Value total =
      (zx_truth((zx_truth(zx_get(current, "propertySelection"))
                     ? zx_get(zx_get(current, "propertySelection"), "length")
                     : zxv_undefined()))
           ? (zx_truth(zx_get(current, "propertySelection"))
                  ? zx_get(zx_get(current, "propertySelection"), "length")
                  : zxv_undefined())
           : zx(0));
  if (zx_truth(total)) {
    {
      Value entries = zx_get(current, "names");
      for (int j = 0; j < zx_length(entries); j++) {
        Value name = zx_get(entries, j);
        zx_method(body, "push",
                  zx_element("p",
                             zx_props("className", zx("explorer-modal-line")),
                             zx_list(name)));
      }
    }
    if ((zx_number(total) > zx_number(storeField("propertyPageSize"))))
      zx_method(
          body, "push",
          zx_element(
              "div", zx_props("className", zx("explorer-dialog-actions")),
              zx_list(
                  zx_element(
                      "button",
                      zx_props(
                          "disabled",
                          zx_bool(!zx_truth(zx_get(current, "index"))),
                          "onClick",
                          zx_bind(previousPage, zx_props("current", current))),
                      zx_list("Previous")),
                  zx_element(
                      "span", zx_object(),
                      zx_list(zx_join(
                          zx_text(zx_join(
                              zx_text(zx_join(
                                  zx_text(zx_join(
                                      zx_text(zx_text(zx(
                                          zx_number(zx_get(current, "index")) +
                                          1))),
                                      "–")),
                                  zx_text(zx(
                                      zx_number(zx_get(current, "index")) +
                                      zx_number(zx_get(zx_get(current, "names"),
                                                       "length")))))),
                              " of ")),
                          zx_text(total)))),
                  zx_element(
                      "button",
                      zx_props("disabled",
                               zx_bool(zx_number(zx(
                                           zx_number(zx_get(current, "index")) +
                                           zx_number(storeField(
                                               "propertyPageSize")))) >=
                                       zx_number(total)),
                               "onClick",
                               zx_bind(nextPage, zx_props("current", current))),
                      zx_list("Next")))));
  }
  Value content = zx_call(zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
                          zx_props("children", zx_list(body)));
  return zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog"),
      zx_props(
          "id", zx("explorer-info"), "open", zx(isOpen), "label",
          zx_bind(currentTitle, zx_props("current", current)), "scrollable",
          zx_bool(1), "width", zx(infoWidth), "onCancel", zx(dismissDialog),
          "children",
          zx_list(
              zx_element("h2",
                         zx_props("className", zx("explorer-modal-title")),
                         zx_list((eq(zx_get(current, "kind"), "info")
                                      ? zx_get(current, "title")
                                      : zx("")))),
              content,
              zx_element(
                  "div",
                  zx_props("className", zx("explorer-dialog-actions"), "when",
                           zx_bool(zx_length(items) > 0)),
                  zx_list(
                      zx_element("button",
                                 zx_props("disabled", editing, "onClick",
                                          zx_bind(editMarks,
                                                  zx_props("items", items))),
                                 zx_list("Emblems and highlighting…")),
                      zx_element(
                          "button",
                          zx_props("when",
                                   zx_bool((zx_length(items) > 0) &&
                                           zx_truth(zx_get(
                                               zx_call(desktopCapabilitiesFn()),
                                               "extensions"))),
                                   "disabled", editing, "onClick",
                                   zx_bind(showPropertyPages,
                                           zx_props("items", items))),
                          zx_list("Additional properties…")))),
              zx_element(
                  "div", zx_props("className", zx("explorer-dialog-actions")),
                  zx_list(
                      zx_element(
                          "button",
                          zx_props(
                              "when",
                              (zx_truth(remote)
                                   ? zx_call(
                                         zx_import("./network-rules.c",
                                                   "canEditServerPermissions"),
                                         remote)
                                   : zx_bool((zx_length(items) > 0) &&
                                             (!zxv_equal(
                                                 zx_get(zx_get(items, zx(0)),
                                                        "mode"),
                                                 zxv_undefined())))),
                              "disabled",
                              zx_bool(zx_truth(read(storeField("busy"))) ||
                                      zx_truth(editing)),
                              "onClick",
                              zx_bind(
                                  changePermissions,
                                  zx_props("remote", remote, "items", items))),
                          zx_list("Permissions…")),
                      zx_element(
                          "button",
                          zx_props(
                              "when",
                              zx_bool((zx_length(items) > 0) &&
                                      (!zxv_equal(
                                          zx_get(zx_get(items, zx(0)), "gid"),
                                          zxv_undefined()))),
                              "disabled",
                              zx_bool(zx_truth(read(storeField("busy"))) ||
                                      zx_truth(editing)),
                              "onClick",
                              zx_bind(changeGroupOwner,
                                      zx_props("items", items))),
                          zx_list("Group…")),
                      zx_element(
                          "button",
                          zx_props("when",
                                   zx_bool((!(!zx_truth(document))) &&
                                           zx_truth(zx_call(
                                               store("canChooseApplication")))),
                                   "disabled", editing, "onClick",
                                   zx_bind(changeApplication,
                                           zx_props("remote", remote, "items",
                                                    items))),
                          zx_list("Default app…")),
                      zx_element(
                          "button",
                          zx_props(
                              "autoFocus",
                              zx_bool(!zx_truth(zx_get(current, "renameItem"))),
                              "className", zx("mui-filled"), "onClick",
                              zx(dismissDialog)),
                          zx_list((zx_truth(editing) ? zx("Cancel")
                                                     : zx("Close")))))))));
}

static Value previewWidth(void) { return zx(700); }

static Value PreviewDialog(void) {
  Value current = dialogState();
  return zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog"),
      zx_props(
          "id", zx("explorer-preview"), "open", zx(isOpen), "label",
          zx_bind(currentTitle, zx_props("current", current)), "width",
          zx(previewWidth), "scrollable", zx_bool(1), "onCancel",
          zx(dismissDialog), "children",
          zx_list(
              zx_element("h2",
                         zx_props("className", zx("explorer-modal-title")),
                         zx_list((eq(zx_get(current, "kind"), "preview")
                                      ? zx_get(current, "title")
                                      : zx("")))),
              zx_element(
                  "p",
                  zx_props("className", zx("explorer-modal-note"), "when",
                           zx_bool(eq(zx_get(current, "kind"), "preview") &&
                                   (zx_number(zx_get(zx_get(current, "note"),
                                                     "length")) > 0))),
                  zx_list((eq(zx_get(current, "kind"), "preview")
                               ? zx_get(current, "note")
                               : zx("")))),
              zx_element(
                  "div", zx_props("className", zx("explorer-preview-body")),
                  zx_list(zx_element(
                      "pre", zx_props("className", zx("explorer-preview-text")),
                      zx_list((eq(zx_get(current, "kind"), "preview")
                                   ? zx_get(current, "text")
                                   : zx("")))))),
              zx_element(
                  "div", zx_props("className", zx("explorer-dialog-actions")),
                  zx_list(zx_element("button",
                                     zx_props("className", zx("mui-filled"),
                                              "onClick", zx(dismissDialog)),
                                     zx_list("Close")))))));
}

static Value launcherTitle(void) { return zx("Rename launcher"); }

static Value launcherWidth(void) { return zx(460); }

static Value renameDisplayName(void) {
  zx_call(store("chooseLauncherRename"), zx_bool(1));
  zx_call(navigation("focusFiles"));
  return zxv_undefined();
}

static Value renameFile(void) {
  return zx_call(store("chooseLauncherRename"), zx_bool(0));
}

static Value remotePreviewWidth(void) { return zx(720); }

static Value failureTitle(Value data) {
  Value title = zx_get(data, "title");
  return title;
}

static Value operationsWidth(void) { return zx(540); }

static Value editDestination(Value value) {
  zx_set(storeField("promptValue"), "value", value);
  return zxv_undefined();
}

static Value destinationKey(Value event) {
  if ((!eq(zx_get(event, "key"), "Enter")))
    return zx_bool(0);
  zx_call(network("renameServerTransfer"));
  return zx_bool(1);
}

static Value skipServer(void) {
  return zx_call(network("repeatServerChoice"), zx("skip"), zxv_undefined());
}

static Value keepServer(void) {
  return zx_call(network("repeatServerChoice"), zx("keep"), zxv_undefined());
}

static Value replaceServer(void) {
  return zx_call(network("repeatServerChoice"), zx("replace"), zxv_undefined());
}

static Value mergeServer(void) {
  return zx_call(network("repeatServerChoice"), zx("merge"), zxv_undefined());
}

static Value replaceServerOnce(void) {
  return zx_call(network("repeatServerChoice"), zx("replace"), zx_bool(0));
}

static Value mergeServerOnce(void) {
  return zx_call(network("repeatServerChoice"), zx("merge"), zx_bool(0));
}

static Value jobsTitle(void) { return zx("File operations"); }

static Value cancelServerBatch(Value data) {
  Value i = zx_get(data, "i");
  return zx_call(network("removeServerBatch"), i);
}

static Value serverBatch(Value batch, Value i) {
  return zx_element(
      "div", zx_object(),
      zx_list(zx_element("p", zx_props("className", zx("explorer-modal-line")),
                         zx_list(zx_call(zx_import("./network-rules.c", "queuedServerLabel"), batch))),
              zx_element("button",
                         zx_props("onClick",
                                  zx_bind(cancelServerBatch, zx_props("i", i))),
                         zx_list("Remove from queue"))));
}

static Value cancelLocalBatch(Value data) {
  Value i = zx_get(data, "i");
  return zx_call(store("removeQueued"), i);
}

static Value localBatch(Value batch, Value i) {
  return zx_element(
      "div", zx_object(),
      zx_list(
          zx_element(
              "p", zx_props("className", zx("explorer-modal-line")),
              zx_list(zx_join(
                  zx_text(zx_join(
                      zx_text(zx_join(
                          zx_text(zx_join(
                              zx_text(zx_join(
                                  zx_text(zx_join(
                                      zx_text(zx_get(batch, "label")), " · ")),
                                  zx_text(zx_get(zx_get(batch, "tasks"),
                                                 "length")))),
                              " · ")),
                          zx_text(zx_get(zx_get(zx_get(batch, "tasks"), zx(0)),
                                         "path")))),
                      " → ")),
                  zx_text(zx_get(zx_get(zx_get(batch, "tasks"), zx(0)),
                                 "destination"))))),
          zx_element(
              "button",
              zx_props("onClick", zx_bind(cancelLocalBatch, zx_props("i", i))),
              zx_list("Remove from queue"))));
}

static Value clearOperations(void) {
  zx_set(storeField("operations"), "value", zx_array());
  return zxv_undefined();
}

static Value sortable(Value field) {
  return zx_call(store("canSortBy"), zx_get(field, "mode"));
}

static Value sortTitle(void) { return zx("Sort by"); }

static Value sortWidth(void) { return zx(400); }

static Value chooseSort(Value data) {
  Value field = zx_get(data, "field");
  return zx_call(store("sortCommand"), zx_get(field, "mode"));
}

static Value sortField(Value data, Value field) {
  Value tab = zx_get(data, "tab");
  return zx_element(
      "button",
      zx_props(
          "autoFocus",
          zx_bool(zxv_equal(zx_get(tab, "sortMode"), zx_get(field, "mode"))),
          "aria-pressed",
          zx_bool(zxv_equal(zx_get(tab, "sortMode"), zx_get(field, "mode"))),
          "onClick", zx_bind(chooseSort, zx_props("field", field))),
      zx_list(zx_join(
          zx_text(((zxv_equal(zx_get(tab, "sortMode"), zx_get(field, "mode")))
                       ? zx("✓ ")
                       : zx(""))),
          zx_text(zx_call(
              zx_import("./shortcut-state.c", "shortcutLabel"), zx_get(field, "label"),
              zx_join("menu.sort.", zx_text(zx_get(field, "mode"))))))));
}

static Value sortAscending(void) {
  return zx_call(store("sortCommand"), zx("ascending"));
}

static Value sortDescending(void) {
  return zx_call(store("sortCommand"), zx("descending"));
}

static Value aboutWidth(void) { return zx(470); }

static Value acceptTemplates(void) {
  zx_call(store("confirmTemplates"));
  zx_call(navigation("focusFiles"));
  return zxv_undefined();
}

static Value selectApplication(Value data) {
  Value app = zx_get(data, "app");
  return zx_call(store("selectGuestApplication"), app);
}

static Value applicationRow(Value data, Value app) {
  Value current = zx_get(data, "current");
  return zx_element(
      "button",
      zx_props("className", zx("explorer-menu-item"), "onClick",
               zx_bind(selectApplication, zx_props("app", app))),
      zx_list(zx_join(
          zx_text(zx_get(app, "name")),
          zx_text(((zxv_equal(zx_get(app, "id"), zx_get(current, "value")))
                       ? zx(" (default)")
                       : zx(""))))));
}

static Value templateTitle(void) { return zx("Choose a template"); }

static Value firstTemplatePage(void) {
  return zx_call(store("templatePage"), zx(0));
}

static Value chooseDocument(Value data) {
  Value index = zx_get(data, "index");
  return zx_call(store("nameDocument"), index);
}

static Value templateRow(Value name, Value index) {
  return zx_element("button",
                    zx_props("className", zx("explorer-menu-item"), "onClick",
                             zx_bind(chooseDocument, zx_props("index", index))),
                    zx_list(name));
}

static Value previousTemplates(void) {
  return zx_call(store("templatePage"), zx(-1));
}

static Value nextTemplates(void) {
  return zx_call(store("templatePage"), zx(1));
}

static Value confirmWidth(void) { return zx(440); }

static Value confirmAction(Value data) {
  Value current = zx_get(data, "current");
  {
    if ((eq(zx_get(current, "kind"), "openMany") &&
         zx_truth(zx_get(current, "remoteItems")))) {
      zx_call(store("closeDialog"));
      zx_call(network("openServerItems"), zx_get(current, "remoteItems"),
              zx_bool(1), zx_get(current, "value"),
              zx_get(current, "folderTarget"));
    } else if (eq(zx_get(current, "kind"), "openMany"))
      zx_call(store("confirmOpen"));
    else if (eq(zx_get(current, "kind"), "restoreParents"))
      zx_call(store("confirmRestoreParents"));
    else if (eq(zx_get(current, "kind"), "closeWindow"))
      zx_call(zx_import("./windows.c", "confirmWindowClose"));
    else if (eq(zx_get(current, "kind"), "closePane"))
      zx_call(navigation("confirmClosePane"));
    else if (eq(zx_get(current, "kind"), "execute"))
      zx_call(store("confirmRun"));
    else
      zx_call(store("confirmDefault"));
    zx_call(navigation("focusFiles"));
  }
  return zxv_undefined();
}
static Value trustAndRun(void) {
  zx_call(store("confirmRun"), zx_bool(0), zx_bool(1));
  zx_call(navigation("focusFiles"));
  return zxv_undefined();
}
static Value runInTerminal(void) {
  zx_call(store("confirmRun"), zx_bool(1));
  zx_call(navigation("focusFiles"));
  return zxv_undefined();
}
static Value LauncherRenameDialog(Value current) {
  Value content = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
      zx_props(
          "children",
          zx_list(zx_element("h2",
                             zx_props("className", zx("explorer-modal-title")),
                             zx_list("Rename ", zx_get(current, "value"))),
                  zx_element("p",
                             zx_props("className", zx("explorer-modal-line")),
                             zx_list("Change the name shown for the launcher "
                                     "or rename the file itself?")))));
  Value buttons = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_actions"),
      zx_props("children",
               zx_list(zx_element("button",
                                  zx_props("className", zx("mui-filled"),
                                           "autoFocus", zx_bool(1), "onClick",
                                           zx(renameDisplayName)),
                                  zx_list("Rename launcher")),
                       zx_element("button", zx_props("onClick", zx(renameFile)),
                                  zx_list("Rename file")),
                       zx_element("button",
                                  zx_props("className", zx("mui-outlined"),
                                           "onClick", zx(dismissDialog)),
                                  zx_list("Cancel")))));
  return zx_call(zx_import("ziran/ui/surfaces.c", "ui_dialog"),
                 zx_props("id", zx("explorer-launcher-rename"), "open",
                          zx(isOpen), "label", zx(launcherTitle), "width",
                          zx(launcherWidth), "onCancel", zx(dismissDialog),
                          "children", zx_list(content, buttons)));
}

static Value ServerPreviewDialog(Value current) {
  Value preview =
      ((zxv_equal(
           zx_get(read(zx_call(zx_import("./server-preview.c", "previewSignal"))), "uri"),
           (zx_truth((zx_truth(zx_get(current, "remoteItems"))
                          ? zx_get(zx_get(current, "remoteItems"), zx(0))
                          : zxv_undefined()))
                ? zx_get((zx_truth(zx_get(current, "remoteItems"))
                              ? zx_get(zx_get(current, "remoteItems"), zx(0))
                              : zxv_undefined()),
                         "uri")
                : zxv_undefined())))
           ? read(zx_call(zx_import("./server-preview.c", "previewSignal")))
           : zxv_undefined());
  Value content = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
      zx_props(
          "children",
          zx_list(
              zx_element("h2",
                         zx_props("className", zx("explorer-modal-title")),
                         zx_list(zx_get(current, "title"))),
              ((!zxv_equal((zx_truth(preview) ? zx_get(preview, "image")
                                              : zxv_undefined()),
                           zxv_undefined()))
                   ? zx_element("img",
                                zx_props("className", zx("explorer-image fit"),
                                         "src", zx_get(preview, "image"), "alt",
                                         zx_get(current, "title")),
                                zx_array())
                   : zx_null()),
              (zx_truth((zx_truth(preview) ? zx_get(preview, "dimensions")
                                           : zxv_undefined()))
                   ? zx_element("p", zx_object(),
                                zx_list(zx_get(preview, "dimensions")))
                   : zx_null()),
              ((!zxv_equal((zx_truth(preview) ? zx_get(preview, "text")
                                              : zxv_undefined()),
                           zxv_undefined()))
                   ? zx_element(
                         "pre",
                         zx_props("className", zx("explorer-preview-text")),
                         zx_list(zx_get(preview, "text")))
                   : zx_null()),
              (zx_truth((zx_truth(preview) ? zx_get(preview, "error")
                                           : zxv_undefined()))
                   ? zx_element("p", zx_object(),
                                zx_list(zx_get(preview, "error")))
                   : zx_null()))));
  Value buttons = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_actions"),
      zx_props("children",
               zx_list(zx_element("button",
                                  zx_props("autoFocus", zx_bool(1), "onClick",
                                           zx(dismissDialog)),
                                  zx_list("Close")))));
  return zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog"),
      zx_props("id", zx("explorer-server-preview"), "open", zx(isOpen), "label",
               zx_bind(currentTitle, zx_props("current", current)), "width",
               zx(remotePreviewWidth), "scrollable", zx_bool(1), "onCancel",
               zx(dismissDialog), "children", zx_list(content, buttons)));
}

static Value ServerFailureDialog(Value current) {
  Value title = (zx_truth(zx_get(current, "value"))
                     ? zx("A file or folder already exists")
                     : zx("Server operation failed"));
  Value content = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
      zx_props(
          "children",
          zx_list(
              zx_element("h2",
                         zx_props("className", zx("explorer-modal-title")),
                         zx_list(title)),
              zx_element("p", zx_props("className", zx("explorer-modal-line")),
                         zx_list(zx_get(current, "note"))),
              zx_element("p", zx_props("className", zx("explorer-modal-line")),
                         zx_list(zx_get(current, "text"))),
              zx_element("p",
                         zx_props("when",
                                  zx_bool(!(!zx_truth(
                                      zx_get(current, "replaceable")))),
                                  "className", zx("explorer-modal-line")),
                         zx_list("Replacing ", zx_get(current, "value"),
                                 " may permanently remove the existing file. "
                                 "Enter a different name to keep both.")),
              zx_element(
                  "p",
                  zx_props("when",
                           zx_bool(!(!zx_truth(zx_get(current, "mergeable")))),
                           "className", zx("explorer-modal-line")),
                  zx_list("Merging combines folders and asks about conflicting "
                          "files. Completed copies stay in place.")),
              (zx_truth(zx_get(current, "value"))
                   ? zx_element("input",
                                zx_props("id", zx("explorer-server-copy-name"),
                                         "aria-label",
                                         zx("New destination name"),
                                         "autoFocus", zx_bool(1), "value",
                                         read(storeField("promptValue")),
                                         "onInput", zx(editDestination),
                                         "onKeyDown", zx(destinationKey)),
                                zx_array())
                   : zx_null()),
              zx_element(
                  "div",
                  zx_props("className", zx("explorer-preview-tools"), "when",
                           zx_bool(((zx_number(zx_get(current, "index")) > 0) ||
                                    (!(!zx_truth(
                                        zx_get(current, "nestedConflict"))))) &&
                                   (!(!zx_truth(zx_get(current, "value")))))),
                  zx_list(zx_element("button",
                                     zx_props("className", zx("mui-outlined"),
                                              "onClick", zx(skipServer)),
                                     zx_list("Skip all")),
                          zx_element("button",
                                     zx_props("className", zx("mui-outlined"),
                                              "onClick", zx(keepServer)),
                                     zx_list("Keep both for all")),
                          zx_element(
                              "button",
                              zx_props("className", zx("mui-outlined"), "when",
                                       zx_bool(!(!zx_truth(
                                           zx_get(current, "replaceable")))),
                                       "onClick", zx(replaceServer)),
                              zx_list("Replace all files")),
                          zx_element(
                              "button",
                              zx_props("className", zx("mui-outlined"), "when",
                                       zx_bool(!(!zx_truth(
                                           zx_get(current, "mergeable")))),
                                       "onClick", zx(mergeServer)),
                              zx_list("Merge all folders")))),
              zx_element(
                  "p",
                  zx_props("when",
                           zx_bool(zx_number(zx_get(current, "index")) > 0),
                           "className", zx("explorer-modal-line")),
                  zx_list(((zxv_equal(zx_get(current, "index"), zx(1)))
                               ? zx("One item remains.")
                               : zx_join(zx_text(zx_get(current, "index")),
                                         " items remain.")))))));
  Value buttons = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_actions"),
      zx_props(
          "children",
          zx_list(
              zx_element("button",
                         zx_props("autoFocus",
                                  zx_bool(!zx_truth(zx_get(current, "value"))),
                                  "onClick", zx(dismissDialog)),
                         zx_list(((zx_truth(zx_get(current, "index")) ||
                                   zx_truth(zx_get(current, "nestedConflict")))
                                      ? zx("Cancel remaining")
                                      : zx("Cancel")))),
              zx_element(
                  "button",
                  zx_props("when",
                           zx_bool((zx_number(zx_get(current, "index")) > 0) ||
                                   (!(!zx_truth(
                                       zx_get(current, "nestedConflict"))))),
                           "onClick", network("skipServerFailure")),
                  zx_list("Skip")),
              zx_element("button",
                         zx_props("when",
                                  zx_bool(!(!zx_truth(
                                      zx_get(current, "replaceable")))),
                                  "onClick", zx(replaceServerOnce)),
                         zx_list("Replace")),
              zx_element(
                  "button",
                  zx_props("when",
                           zx_bool(!(!zx_truth(zx_get(current, "mergeable")))),
                           "onClick", zx(mergeServerOnce)),
                  zx_list("Merge folders")),
              zx_element(
                  "button",
                  zx_props("when",
                           zx_bool(!(!zx_truth(zx_get(current, "value")))),
                           "onClick", network("renameServerTransfer")),
                  zx_list("Keep both")))));
  return zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog"),
      zx_props("id", zx("explorer-server-failure"), "open", zx(isOpen), "label",
               zx_bind(failureTitle, zx_props("title", title)), "scrollable",
               zx_bool(1), "width", zx(operationsWidth), "onCancel",
               zx(dismissDialog), "children", zx_list(content, buttons)));
}

static Value OperationsDialog(void) {
  Value content = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
      zx_props(
          "children",
          zx_list(
              zx_element("h2",
                         zx_props("className", zx("explorer-modal-title")),
                         zx_list("File operations")),
              (zx_truth(read(storeField("busy")))
                   ? zx_element(
                         "div", zx_object(),
                         zx_list(
                             zx_element("p",
                                        zx_props("className",
                                                 zx("explorer-modal-line")),
                                        zx_list(read(storeField("progress")))),
                             zx_element(
                                 "div",
                                 zx_props("className",
                                          zx("explorer-dialog-actions")),
                                 zx_list(zx_element(
                                             "button",
                                             zx_props("onClick",
                                                      store("togglePause")),
                                             zx_list((zx_truth(read(
                                                          storeField("paused")))
                                                          ? zx("Resume")
                                                          : zx("Pause")))),
                                         zx_element(
                                             "button",
                                             zx_props("onClick",
                                                      store("cancelOperation")),
                                             zx_list("Cancel operation"))))))
                   : zx_null()),
              (zx_truth(zx_call(network("serverProgress")))
                   ? zx_element(
                         "div",
                         zx_object(),
                         zx_list(
                             zx_element(
                                 "p",
                                 zx_props("className",
                                          zx("explorer-modal-line")),
                                 zx_list(zx_call(network("serverProgress")))),
                             zx_element(
                                 "div",
                                 zx_props("className",
                                          zx("explorer-dialog-actions")),
                                 zx_list(
                                     zx_element(
                                         "button",
                                         zx_props(
                                             "when",
                                             zx_call(network("canPauseServer")),
                                             "onClick",
                                             network("toggleServerPause")),
                                         zx_list((zx_truth(read(zx_call(
                                                      network("networkValue"),
                                                      "serverPaused")))
                                                      ? zx("Resume")
                                                      : zx("Pause")))),
                                     zx_element(
                                         "button",
                                         zx_props("onClick",
                                                  network("stopDiscovery")),
                                         zx_list("Cancel server operation"))))))
                   : zx_null()),
              (zx_truth(read(storeField("secondProgress")))
                   ? zx_element(
                         "div",
                         zx_object(),
                         zx_list(
                             zx_element(
                                 "p",
                                 zx_props("className",
                                          zx("explorer-modal-line")),
                                 zx_list(read(storeField("secondProgress")))),
                             zx_element(
                                 "div",
                                 zx_props("className",
                                          zx("explorer-dialog-actions")),
                                 zx_list(
                                     zx_element(
                                         "button",
                                         zx_props("onClick",
                                                  store("pauseSecond")),
                                         zx_list((zx_truth(read(storeField(
                                                      "secondPaused")))
                                                      ? zx("Resume")
                                                      : zx("Pause")))),
                                     zx_element("button",
                                                zx_props("onClick",
                                                         store("cancelSecond")),
                                                zx_list("Cancel operation"))))))
                   : zx_null()),
              zx_method(read(zx_call(network("networkValue"), "serverQueue")),
                        "map", zx(serverBatch)),
              (zx_truth(zx_get(read(storeField("queued")), "length"))
                   ? zx_element(
                         "p", zx_props("className", zx("explorer-modal-line")),
                         zx_list("Waiting transfers start when you close this "
                                 "window."))
                   : zx_null()),
              zx_method(read(storeField("queued")), "map", zx(localBatch)),
              (zx_truth(zx_get(read(storeField("operations")), "length"))
                   ? zx_element(
                         "h2",
                         zx_props("className", zx("explorer-modal-title")),
                         zx_list("Recent operations"))
                   : zx_null()),
              zx_method(read(storeField("operations")), "map", zx(modalLine)),
              (((((((!zx_truth(read(storeField("busy")))) &&
                    (!zx_truth(read(storeField("secondProgress"))))) &&
                   (!zx_truth(zx_call(network("serverProgress"))))) &&
                  (!zx_truth(zx_get(
                      read(zx_call(network("networkValue"), "serverQueue")),
                      "length")))) &&
                 (!zx_truth(zx_get(read(storeField("queued")), "length")))) &&
                (!zx_truth(zx_get(read(storeField("operations")), "length"))))
                   ? zx_element(
                         "p", zx_props("className", zx("explorer-modal-line")),
                         zx_list("No file operations this session."))
                   : zx_null()))));
  Value buttons = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_actions"),
      zx_props("children",
               zx_list(zx_element("button",
                                  zx_props("disabled",
                                           zx_bool(!zx_truth(zx_get(
                                               read(storeField("operations")),
                                               "length"))),
                                           "onClick", zx(clearOperations)),
                                  zx_list("Clear history")),
                       zx_element("button",
                                  zx_props("autoFocus", zx_bool(1), "onClick",
                                           zx(dismissDialog)),
                                  zx_list("Close")))));
  return zx_call(zx_import("ziran/ui/surfaces.c", "ui_dialog"),
                 zx_props("id", zx("explorer-jobs"), "open", zx(isOpen),
                          "label", zx(jobsTitle), "scrollable", zx_bool(1),
                          "width", zx(operationsWidth), "onCancel",
                          zx(dismissDialog), "children",
                          zx_list(content, buttons)));
}

static Value SortDialog(void) {
  Value tab = zx_call(store("currentTab"));
  Value fields = zx_method(storeField("sortOptions"), "filter", zx(sortable));
  Value content = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
      zx_props(
          "children",
          zx_list(
              zx_element("h2",
                         zx_props("className", zx("explorer-modal-title")),
                         zx_list("Sort by")),
              zx_method(fields, "map",
                        zx_bind(sortField, zx_props("tab", tab))),
              zx_element(
                  "div", zx_props("className", zx("explorer-preview-tools")),
                  zx_list(
                      zx_element("button",
                                 zx_props("aria-pressed",
                                          zx_bool(!zx_truth(
                                              zx_get(tab, "sortReverse"))),
                                          "onClick", zx(sortAscending)),
                                 zx_list(zx_call(
                                     zx_import("./shortcut-state.c", "shortcutLabel"),
                                     (zx_truth(zx_get(tab, "sortReverse"))
                                          ? zx("Ascending")
                                          : zx("✓ Ascending")),
                                     zx("menu.sort.ascending")))),
                      zx_element(
                          "button",
                          zx_props("aria-pressed", zx_get(tab, "sortReverse"),
                                   "onClick", zx(sortDescending)),
                          zx_list(
                              zx_call(zx_import("./shortcut-state.c", "shortcutLabel"),
                                      (zx_truth(zx_get(tab, "sortReverse"))
                                           ? zx("✓ Descending")
                                           : zx("Descending")),
                                      zx("menu.sort.descending")))))))));
  Value buttons = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_actions"),
      zx_props("children", zx_list(zx_element(
                               "button", zx_props("onClick", zx(dismissDialog)),
                               zx_list("Done")))));
  return zx_call(zx_import("ziran/ui/surfaces.c", "ui_dialog"),
                 zx_props("id", zx("explorer-sort"), "scrollable", zx_bool(1),
                          "open", zx(isOpen), "label", zx(sortTitle), "width",
                          zx(sortWidth), "onCancel", zx(dismissDialog),
                          "children", zx_list(content, buttons)));
}

static Value AboutTemplatesDialog(Value current) {
  Value content = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
      zx_props(
          "children",
          zx_list(
              zx_element("h2",
                         zx_props("className", zx("explorer-modal-title")),
                         zx_list(zx_get(current, "title"))),
              zx_element(
                  "p", zx_object(),
                  zx_list("Save a document in this folder, then choose File → "
                          "Create from template in any local folder to make a "
                          "copy. The original stays here.")),
              zx_element("p", zx_object(), zx_list(zx_get(current, "value"))),
              zx_element("button",
                         zx_props("aria-pressed",
                                  zx_bool(!zx_truth(
                                      read(storeField("explainTemplates")))),
                                  "onClick", store("toggleTemplateHelp")),
                         zx_list((zx_truth(read(storeField("explainTemplates")))
                                      ? zx("")
                                      : zx("✓ ")),
                                 "Don’t show this explanation again")))));
  Value buttons = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_actions"),
      zx_props("children",
               zx_list(zx_element("button",
                                  zx_props("className", zx("mui-outlined"),
                                           "onClick", zx(dismissDialog)),
                                  zx_list("Cancel")),
                       zx_element(
                           "button",
                           zx_props("className", zx("mui-filled"), "disabled",
                                    zx_bool((zxv_equal(zx_get(current, "index"),
                                                       zx(1))) &&
                                            zx_truth(read(storeField("busy")))),
                                    "onClick", zx(acceptTemplates)),
                           zx_list(zx_get(current, "text"))))));
  return zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog"),
      zx_props("id", zx("explorer-about-templates"), "open", zx(isOpen),
               "label", zx_bind(currentTitle, zx_props("current", current)),
               "width", zx(aboutWidth), "scrollable", zx_bool(1), "onCancel",
               zx(dismissDialog), "children", zx_list(content, buttons)));
}

static Value GuestChooserDialog(Value current) {
  Value content = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
      zx_props(
          "children",
          zx_list(
              zx_element("h2",
                         zx_props("className", zx("explorer-modal-title")),
                         zx_list(zx_get(current, "title"))),
              zx_element("p", zx_object(), zx_list(zx_get(current, "text"))),
              zx_method(
                  zx_get(current, "applications"), "map",
                  zx_bind(applicationRow, zx_props("current", current))))));
  Value buttons = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_actions"),
      zx_props("children", zx_list(zx_element(
                               "button", zx_props("onClick", zx(dismissDialog)),
                               zx_list("Cancel")))));
  return zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog"),
      zx_props("id", zx("explorer-applications"), "open", zx(isOpen), "label",
               zx_bind(currentTitle, zx_props("current", current)), "width",
               zx(deleteWidth), "scrollable", zx_bool(1), "onCancel",
               zx(dismissDialog), "children", zx_list(content, buttons)));
}

static Value TemplatesDialog(Value current) {
  Value content = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
      zx_props(
          "children",
          zx_list(
              zx_element("h2",
                         zx_props("className", zx("explorer-modal-title")),
                         zx_list(zx_get(current, "title"))),
              zx_element(
                  "button",
                  zx_props("when",
                           zx_bool(!zxv_equal(zx_get(current, "value"),
                                              storeField("templateFolder"))),
                           "onClick", zx(firstTemplatePage)),
                  zx_list("Up one folder")),
              zx_element("p",
                         zx_props("when", zx_bool(!(!zx_truth(
                                              zx_get(current, "text"))))),
                         zx_list(zx_get(current, "text"))),
              zx_method(zx_get(current, "names"), "map", zx(templateRow)))));
  Value buttons = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_actions"),
      zx_props(
          "children",
          zx_list(zx_element(
                      "button",
                      zx_props("when",
                               zx_bool(zx_number(zx_get(current, "index")) > 0),
                               "onClick", zx(previousTemplates)),
                      zx_list("Previous")),
                  zx_element(
                      "button",
                      zx_props("when",
                               zx_bool(!(!zx_truth(zx_get(current, "note")))),
                               "onClick", zx(nextTemplates)),
                      zx_list("Next")),
                  zx_element("button",
                             zx_props("className", zx("mui-outlined"),
                                      "onClick", zx(dismissDialog)),
                             zx_list("Cancel")))));
  return zx_call(zx_import("ziran/ui/surfaces.c", "ui_dialog"),
                 zx_props("id", zx("explorer-templates"), "open", zx(isOpen),
                          "label", zx(templateTitle), "width", zx(deleteWidth),
                          "scrollable", zx_bool(1), "onCancel",
                          zx(dismissDialog), "children",
                          zx_list(content, buttons)));
}

static Value ConfirmationDialog(Value current) {
  Value content = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
      zx_props(
          "children",
          zx_list(
              zx_element("h2",
                         zx_props("className", zx("explorer-modal-title")),
                         zx_list(zx_get(current, "title"))),
              zx_element("p", zx_props("className", zx("explorer-modal-line")),
                         zx_list(zx_get(current, "text"))),
              (eq(zx_get(current, "kind"), "restoreParents")
                   ? zx_method(zx_get(current, "names"), "map", zx(modalLine))
                   : zx_null()),
              ((eq(zx_get(current, "kind"), "execute") &&
                zx_truth(zx_get(current, "note")))
                   ? zx_element(
                         "p", zx_props("className", zx("explorer-modal-line")),
                         zx_list(zx_get(current, "note")))
                   : zx_null()),
              (eq(zx_get(current, "kind"), "execute")
                   ? zx_element(
                         "p", zx_props("className", zx("explorer-modal-line")),
                         zx_list((zx_truth(zx_get(current, "launcherLink"))
                                      ? zx("Only open links you trust.")
                                      : zx("Only run programs you trust. This "
                                           "program can read and change your "
                                           "files."))))
                   : zx_null()))));
  Value buttons = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_actions"),
      zx_props(
          "children",
          zx_list(
              zx_element("button",
                         zx_props("className", zx("mui-outlined"), "autoFocus",
                                  zx_bool(1), "onClick", zx(dismissDialog)),
                         zx_list("Cancel")),
              zx_element(
                  "button",
                  zx_props(
                      "className", zx("mui-filled"), "onClick",
                      zx_bind(confirmAction, zx_props("current", current))),
                  zx_list(
                      (eq(zx_get(current, "kind"), "restoreParents")
                           ? zx("Create and Restore")
                           : (eq(zx_get(current, "kind"), "closeWindow")
                                  ? (eq(zx_get(current, "value"), "all")
                                         ? zx("Close all windows")
                                         : zx("Close window"))
                                  : (eq(zx_get(current, "kind"), "closePane")
                                         ? zx("Close tabs")
                                         : (eq(zx_get(current, "kind"),
                                               "openMany")
                                                ? zx("Open all")
                                                : (eq(zx_get(current, "kind"),
                                                      "execute")
                                                       ? (zx_truth(zx_get(
                                                              current,
                                                              "launcherLink"))
                                                              ? zx("Open")
                                                              : zx("Run"))
                                                       : zx("Set "
                                                            "default")))))))),
              zx_element(
                  "button",
                  zx_props("when",
                           zx_bool(eq(zx_get(current, "kind"), "execute") &&
                                   (!(!zx_truth(zx_get(current, "note"))))),
                           "title",
                           zx("Open this launcher without asking until its "
                              "contents change"),
                           "onClick", zx(trustAndRun)),
                  zx_list((zx_truth(zx_get(current, "launcherLink"))
                               ? zx("Trust and Open")
                               : zx("Trust and Run")))),
              zx_element(
                  "button",
                  zx_props(
                      "when",
                      zx_bool((eq(zx_get(current, "kind"), "execute") &&
                               (!zx_truth(zx_get(current, "note")))) &&
                              zx_truth(zx_get(zx_call(desktopCapabilitiesFn()),
                                              "terminal"))),
                      "onClick", zx(runInTerminal)),
                  zx_list("Run in Terminal")))));
  return zx_call(zx_import("ziran/ui/surfaces.c", "ui_dialog"),
                 zx_props("id", zx("explorer-default-app"), "scrollable",
                          zx_bool(1), "open", zx(isOpen), "label",
                          zx_bind(currentTitle, zx_props("current", current)),
                          "width", zx(confirmWidth), "onCancel",
                          zx(dismissDialog), "children",
                          zx_list(content, buttons)));
}

static Value OtherDialogs(void) {
  if (eq(dialogKind(), "extensions"))
    return zx_call(zx_import("./extensions.c", "ExtensionDialog"));
  Value current = dialogState();
  if (eq(zx_get(current, "kind"), "launcherRename"))
    return LauncherRenameDialog(current);
  if (eq(zx_get(current, "kind"), "serverPreview"))
    return ServerPreviewDialog(current);
  if (eq(zx_get(current, "kind"), "serverFailure"))
    return ServerFailureDialog(current);
  if (eq(zx_get(current, "kind"), "operations"))
    return OperationsDialog();
  if (eq(zx_get(current, "kind"), "sort"))
    return SortDialog();
  if (eq(zx_get(current, "kind"), "aboutTemplates"))
    return AboutTemplatesDialog(current);
  if ((eq(zx_get(current, "kind"), "guestChooser") &&
       zx_truth(zx_get(current, "applications"))))
    return GuestChooserDialog(current);
  if (eq(zx_get(current, "kind"), "templates"))
    return TemplatesDialog(current);
  if ((((((eq(zx_get(current, "kind"), "execute") ||
           eq(zx_get(current, "kind"), "defaultApp")) ||
          eq(zx_get(current, "kind"), "closeWindow")) ||
         eq(zx_get(current, "kind"), "restoreParents")) ||
        eq(zx_get(current, "kind"), "closePane")) ||
       eq(zx_get(current, "kind"), "openMany")))
    return ConfirmationDialog(current);
  if (eq(zx_get(current, "kind"), "delete")) {
    return DeleteDialog();
  }
  if (eq(zx_get(current, "kind"), "preview")) {
    return PreviewDialog();
  }
  return (eq(zx_get(current, "kind"), "info")
              ? InfoDialog()
              : zx_element("div", zx_object(), zx_array()));
}
Value Dialogs(void) {
  return zx_element("div", zx_object(),
                    zx_list(PromptDialog(), OtherDialogs(), ImagePreview()));
}

static Value imageOpen(void) {
  return zx_bool(!eq(read(imageState("imagePreview")), ""));
}

static Value imageTitle(void) { return read(imageState("imagePreview")); }

static Value imageWidth(void) { return zx(780); }

static Value closeImage(void) {
  zx_set(imageState("imagePreview"), "value", zx(""));
  return zxv_undefined();
}

static Value previousImage(void) {
  return zx_call(artwork("stepPreview"), zx(-1));
}

static Value nextImage(void) { return zx_call(artwork("stepPreview"), zx(1)); }

static Value toggleFit(void) {
  zx_set(imageState("previewFit"), "value",
         zx_bool(!zx_truth(read(imageState("previewFit")))));
  return zxv_undefined();
}

static Value zoomOut(void) {
  zx_set(imageState("previewFit"), "value", zx_bool(0));
  zx_set(imageState("previewScale"), "value", zoom(zx(-25)));
  return zxv_undefined();
}
static Value zoomIn(void) {
  zx_set(imageState("previewFit"), "value", zx_bool(0));
  zx_set(imageState("previewScale"), "value", zoom(zx(25)));
  return zxv_undefined();
}

static Value ImagePreview(void) {
  Value image = zx_call(artwork("artwork"), read(imageState("imagePreview")),
                        read(imageState("imageRevision")),
                        imageState("previewSize"), zx_bool(1));
  Value content = zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog_body"),
      zx_props(
          "children",
          zx_list(
              zx_element("p", zx_props("className", zx("explorer-modal-note")),
                         zx_list(read(imageState("imagePreview")))),
              (((!zxv_equal(image, zxv_undefined())) &&
                (!zxv_equal(zx_get(image, "image"), zxv_undefined())))
                   ? zx_element(
                         "img",
                         zx_props("className",
                                  (zx_truth(read(imageState("previewFit")))
                                       ? zx("explorer-image fit")
                                       : zx("explorer-image")),
                                  "src", zx_get(image, "image"), "alt",
                                  read(imageState("imagePreview")), "style",
                                  (zx_truth(read(imageState("previewFit")))
                                       ? zx("")
                                       : zx_join(zx_text(zx_join(
                                                     "width:",
                                                     zx_text(read(imageState(
                                                         "previewScale"))))),
                                                 "%;"))),
                         zx_array())
                   : (((!zxv_equal(image, zxv_undefined())) &&
                       zx_truth(zx_get(image, "ready")))
                          ? zx_element("p", zx_props("role", zx("status")),
                                       zx_list(zx_get(image, "error")))
                          : zxv_undefined())))));
  Value buttons =
      zx_call(zx_import("ziran/ui/surfaces.c", "ui_dialog_actions"),
              zx_props("children",
                       zx_list(zx_element("button",
                                          zx_props("autoFocus", zx_bool(1),
                                                   "onClick", zx(closeImage)),
                                          zx_list("Close")))));
  return zx_call(
      zx_import("ziran/ui/surfaces.c", "ui_dialog"),
      zx_props(
          "id", zx("explorer-image-preview"), "open", zx(imageOpen), "label",
          zx(imageTitle), "width", zx(imageWidth), "scrollable", zx_bool(1),
          "onCancel", zx(closeImage), "children",
          zx_list(
              zx_element("h2", zx_object(), zx_list("Image preview")),
              zx_element(
                  "div", zx_props("className", zx("explorer-preview-tools")),
                  zx_list(
                      zx_element("button",
                                 zx_props("aria-label", zx("Previous image"),
                                          "onClick", zx(previousImage)),
                                 zx_list("Previous")),
                      zx_element("button",
                                 zx_props("aria-label", zx("Next image"),
                                          "onClick", zx(nextImage)),
                                 zx_list("Next")),
                      zx_element("button",
                                 zx_props("aria-pressed",
                                          read(imageState("previewFit")),
                                          "onClick", zx(toggleFit)),
                                 zx_list("Fit")),
                      zx_element("button",
                                 zx_props("aria-label", zx("Zoom out"),
                                          "onClick", zx(zoomOut)),
                                 zx_list("−")),
                      zx_element(
                          "span", zx_object(),
                          zx_list(zx_join(
                              zx_text(read(imageState("previewScale"))), "%"))),
                      zx_element("button",
                                 zx_props("aria-label", zx("Zoom in"),
                                          "onClick", zx(zoomIn)),
                                 zx_list("+")))),
              content, buttons)));
}

#include "dialogs-menu.h"
