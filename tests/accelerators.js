// Dispatch every bound action from a new Thunar profile through Explorer's
// actual shortcut resolver and key handler. Record the requested operations
// without performing file actions or opening dialogs in the user's session.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const labels = require("./shortcut-loader.js");
assert.equal(labels.displayBinding("Ctrl+Shift+N"), "Shift+Ctrl+N");
assert.equal(labels.displayBinding("Alt+Enter"), "Alt+Return");
assert.equal(labels.displayBinding("Alt+ArrowUp"), "Alt+Up");
const expected = {
  back: ["goBack"],
  "cancel-search": ["reload"],
  "close-all-windows": ["closeWindows", true, false],
  "close-tab": ["closePaneTab"],
  "close-window": ["closeWindows", false, false],
  contents: ["openHelp"],
  copy: ["copySelection", false],
  "create-folder": ["newFolderHere"],
  cut: ["copySelection", true],
  delete: ["askDelete"],
  forward: ["goForward"],
  "invert-selection": ["invertSelection"],
  "new-tab": ["newTab"],
  "new-window": ["newWindow", false],
  open: ["activate", 2],
  "open-file-menu": ["openMenu", 1],
  "open-home": ["goHome"],
  "open-in-new-tab": ["openSelectedFolders", false],
  "open-in-new-window": ["newWindow", true],
  "open-location": ["editLocation"],
  "open-parent": ["goUp"],
  paste: ["pasteHere", null, null],
  properties: ["showProperties"],
  redo: ["redo"],
  reload: ["reload"],
  rename: ["renameSelected", false],
  search: ["openPrompt", "search", ""],
  "select-all-files": ["selectAll"],
  "select-by-pattern": ["openPrompt", "pattern", ""],
  "sendto-shortcuts": ["addBookmarks"],
  "show-hidden": ["toggleHidden"],
  "switch-next-tab": ["switchTab", 1],
  "switch-previous-tab": ["switchTab", -1],
  "toggle-side-pane": ["toggleSidebar"],
  "toggle-split-view": ["requestSplit"],
  "trash-delete": ["trashSelected"],
  undo: ["undo"],
  "unselect-all-files": ["clearSelection"],
  "view-as-compact-list": ["setViewMode", "compact"],
  "view-as-detailed-list": ["setViewMode", "list"],
  "view-as-icons": ["setViewMode", "icons"],
  "view-menubar": ["toggleMenubar"],
  "view-side-pane-shortcuts": ["toggleSidePane", false],
  "view-side-pane-tree": ["toggleSidePane", true],
  "zoom-in": ["changeZoom", 1],
  "zoom-out": ["changeZoom", -1],
  "zoom-reset": ["changeZoom", 0]
};
const names = {
  BackSpace: "Backspace",
  Back: "BrowserBack",
  Forward: "BrowserForward",
  Reload: "BrowserRefresh",
  Search: "BrowserSearch",
  Return: "Enter",
  Left: "ArrowLeft",
  Right: "ArrowRight",
  Up: "ArrowUp",
  ISO_Left_Tab: "Tab",
  Page_Down: "PageDown",
  Page_Up: "PageUp",
  KP_Delete: "Delete",
  KP_0: "0",
  KP_Add: "+",
  plus: "+",
  equal: "=",
  minus: "-",
  KP_Subtract: "-"
};
const tab = { id: 1, cwd: "/", focus: 2, searching: false };
const calls = [];
const signal = (value) => ({ value });
const host = {
  signal,
  applicationMenu: 7,
  activePane: signal(0),
  actions: signal([]),
  bookmarks: signal([]),
  sortOptions: [],
  statusOptions: [],
  bulkOpen: signal(false),
  preferencesOpen: signal(false),
  marksOpen: signal(false),
  editingLocation: signal(false),
  imagePreview: signal(""),
  dialog: signal({ kind: "" }),
  context: signal(null),
  menuIndex: signal(0),
  busy: signal(false)
};
const operations = [...new Set(Object.values(expected).map(([name]) => name)),
  "runShortcut", "acceptLocation", "setMenuIndex", "stepPreview", "selectTab"];
const modules = {};
modules["./bindings.c"] = modules["./shortcuts.c"] = require("./shortcut-loader.js");
modules["./store-core.c"] = { storeValue: key => host[key] };
const state = require("./shortcut-state-loader.js");
for (const id of ["./binding-state.c", "./shortcut-state.c"])
  modules[id] = state(id, host, name => modules[name]);
const keyboard = modules["./shortcut-state.c"];
const bindingMap = modules["./binding-state.c"].bindingSignal();
modules["./keys"] = {
  handleKey(event) {
    const [handled, recorded] = modules["./shortcuts.c"].handleKey(
      event, host, tab, bindingMap.value, operations
    );
    calls.push(...recorded);
    return handled;
  }
};
const bindings = fs.readFileSync(process.argv[2], "utf8");
const seen = new Set();
const paths = new Set();
const entries = /gtk_accel_path "<Actions>\/([^/]+)\/([^"]+)" "([^"]+)"/g;
for (const [, group, name, accel] of bindings.matchAll(entries)) {
  const action = name.replace(/-(?:alt-?)?\d+$|-alt$/, "");
  const key = accel.replace(/<[^>]+>/g, "");
  const event = {
    key: names[key] ?? key,
    ctrlKey: accel.includes("<Primary>"),
    shiftKey: accel.includes("<Shift>"),
    altKey: accel.includes("<Alt>")
  };
  const label = `${group}/${name} (${accel})`;
  assert.ok(Object.hasOwn(expected, action), `Unhandled Thunar binding ${label}`);
  tab.searching = action === "cancel-search";
  calls.length = 0;
  assert.equal(modules["./keys"].handleKey(event), true, label);
  assert.deepEqual(calls, [expected[action]], label);
  // Escape belongs to the active search, dialog or file selection. All other
  // default commands must also be reachable after rebinding in the editor.
  if (key !== "Escape") {
    const shortcuts = keyboard;
    const id = modules["./shortcuts.c"].chord(event);
    assert.ok(shortcuts.activeOwner(id), label);
    bindingMap.value = { [id]: "F7" };
    assert.equal(shortcuts.resolveShortcut(id), "", label);
    calls.length = 0;
    assert.equal(modules["./keys"].handleKey({ key: "F7" }), true, label);
    assert.deepEqual(calls, [expected[action]], label);
    bindingMap.value = {};
  }
  paths.add(group + "/" + name);
  seen.add(action);
}
assert.ok(paths.size >= 64, `Only ${paths.size} default bindings in Thunar profile`);
assert.deepEqual([...seen].sort(), Object.keys(expected).sort());
console.log(
  `${paths.size} Thunar bindings dispatched to ${seen.size} Explorer actions`
);

// Top-level menu mnemonics appear in the Thunar profile without accelerators.
// Reassigning one must leave the independent File menu shortcut intact.
for (const [index, menu] of ["file", "edit", "view", "go", "bookmarks", "help"].entries()) {
  assert.ok(bindings.includes(`/${menu}-menu" ""`), menu);
  const key = "Alt+" + menu[0].toUpperCase();
  const shortcuts = keyboard;
  assert.ok(shortcuts.activeOwner(key));
  bindingMap.value = { [key]: "F7" };
  assert.equal(shortcuts.resolveShortcut(key), "");
  calls.length = 0;
  assert.equal(modules["./keys"].handleKey({ key: "F7" }), true);
  assert.deepEqual(calls, [["openMenu", index + 1]]);
  assert.equal(shortcuts.resolveShortcut("F10"), "F10");
  bindingMap.value = {};
}

// Thunar exposes these as independently assignable actions with no default.
for (const [path, command] of [
  ["Thunarwindow/menu", "menu.application"],
  ["ThunarActionManager/cut-2", "menu.2.cut"],
  ["ThunarActionManager/move-to-trash", "menu.1.moveToTrash"],
  ["ThunarWindow/remove-from-recent", "menu.1.removeRecent"]
]) {
  assert.ok(bindings.includes(`/${path}" ""`), path);
  const shortcuts = keyboard;
  assert.equal(shortcuts.shortcut(command), "");
  bindingMap.value = { [command]: "F8" };
  assert.equal(shortcuts.resolveShortcut("F8"), command);
  assert.equal(shortcuts.resolveShortcut("Delete"), "Delete");
  assert.equal(shortcuts.resolveShortcut("Ctrl+X"), "Ctrl+X");
  bindingMap.value = {};
}

// Custom actions receive the physical key, never the default key of a command
// that was moved to another binding. Both assignments can coexist.
const keys = modules["./keys"];
host.actions.value = [{ shortcut: "Ctrl+F7" }, { shortcut: "Alt+J" }, { shortcut: "Ctrl+N" }];
bindingMap.value = { "Ctrl+N": "Shift+F8" };
for (const [event, expectedCall] of [
  [{ ctrlKey: true, key: "F7" }, ["runShortcut", "Ctrl+F7"]],
  [{ altKey: true, key: "j" }, ["runShortcut", "Alt+J"]],
  [{ shiftKey: true, key: "F8" }, ["newWindow", false]],
  [{ ctrlKey: true, key: "n" }, ["runShortcut", "Ctrl+N"]]
]) {
  calls.length = 0;
  assert.equal(keys.handleKey(event), true);
  assert.deepEqual(calls, [expectedCall]);
}

function checkKey(event, handled, expectedCalls) {
  calls.length = 0;
  assert.equal(keys.handleKey(event), handled);
  assert.deepEqual(calls, expectedCalls);
}
bindingMap.value = {};
host.actions.value = [];
host.editingLocation.value = true;
checkKey({ key: "Tab" }, false, []);
checkKey({ key: "Tab", ctrlKey: true }, true, [["acceptLocation", ""], ["switchTab", 1]]);
host.editingLocation.value = false;
host.menuIndex.value = 1;
checkKey({ key: "ArrowLeft" }, true, [["openMenu", 6]]);
host.menuIndex.value = 6;
checkKey({ key: "ArrowRight" }, true, [["openMenu", 1]]);
host.menuIndex.value = 7;
checkKey({ key: "ArrowLeft" }, false, []);
checkKey({ key: "Escape" }, true, [["setMenuIndex", 0]]);
host.menuIndex.value = 0;
host.imagePreview.value = "picture";
checkKey({ key: "ArrowRight" }, true, [["stepPreview", 1]]);
host.imagePreview.value = "";
checkKey({ key: "9", altKey: true }, true, [["selectTab", 8]]);
