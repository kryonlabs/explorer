const assert = require("node:assert/strict");
let data;
const host = {
  signal: (value) => ({ value }),
  readData: () => data,
  writeData: (_, key, text) => {
    assert.equal(key, "actions");
    data = text;
  },
  parseJson: (text) => ({ ok: true, value: JSON.parse(text) })
};
const runAction = require("./compiled-fixture.js")("action");
const command = new Proxy({}, {
  get: (_, method) => (...args) => runAction(method, JSON.stringify(args))
});
const a = require("./controller-loader.js")("actions", host, "actionSignal", () => command);
a.actions = a.actionSignal();
for (const name of ["actionArgs", "actionMatches", "actionProblem"]) a[name] = command[name];
const x = a.customActionTarget({ name: "a ' %f.txt", kind: "file" }, "/one/a ' %f.txt");
const y = a.customActionTarget({ name: "$b.PNG", kind: "file" }, "/two/$b.PNG");
const items = [x, y];
const action = {
  name: "Show",
  command: "viewer %F",
  types: "Text Image",
  range: "2-3",
  patterns: "*.txt; *.png"
};
assert.equal(a.actionProblem(action), "");
assert(a.actionMatches(action, items));
for (const command of ["viewer", "viewer %f", "viewer %n %%F", "viewer %d \\%D"]) {
  assert(!a.actionMatches({ ...action, command }, items));
  assert.deepEqual(a.actionArgs(command, items), []);
  assert(a.actionMatches({ ...action, command, range: "" }, [x]));
}
for (const command of ["viewer %F", "viewer %f %N", 'viewer "%D"']) {
  assert(a.actionMatches({ ...action, command }, items));
}
assert(!a.actionMatches(action, [x]));
assert(!a.actionMatches({ ...action, types: "Text" }, items));
assert(!a.actionMatches({ ...action, patterns: "*.txt" }, items));
assert(a.actionMatches({ ...action, range: "2-" }, items));
assert(a.actionProblem({ ...action, range: "4-2" }));
assert.deepEqual(
  a.actionArgs(`viewer "one two" --name=%n %f %d %F %N %D %% ''`, items),
  [
    "viewer",
    "one two",
    "--name=" + x.name,
    x.path,
    "/one",
    x.path,
    y.path,
    x.name,
    y.name,
    "/one",
    "/two",
    "%",
    ""
  ]
);
for (const cmd of ["%f", "x %Z", 'x "', "x %Fextra", "x --all=%F"])
  assert.deepEqual(a.actionArgs(cmd, items), []);
assert.deepEqual(a.actionArgs("x %N", Array(512).fill(x)), []);
a.saveActions([action]);
a.actions.value = [];
a.loadActions();
assert.deepEqual(a.actions.value, [{ ...action, id: "1" }]);
data = "[null,{},12]";
a.loadActions();
assert.deepEqual(a.actions.value, []);
for (const shortcut of ["Ctrl+F13", "Alt+F35", "Ctrl+Alt+N", "Ctrl+Shift+K", "Alt+Shift+K", "Ctrl+F7", "Shift+F8", "Alt+J"]) {
  assert.equal(a.actionProblem({ ...action, shortcut }), "", shortcut);
}
for (const shortcut of ["K", "Shift+K", "Shift+F10", "Alt+3", "Escape", "Ctrl+F36"]) {
  assert.ok(a.actionProblem({ ...action, shortcut }), shortcut);
}
a.saveActions([{ ...action, shortcut: "Ctrl+Shift+K" }]);
a.loadActions();
assert.equal(a.actions.value[0].shortcut, "Ctrl+Shift+K");
const grouped = { ...action, submenu: "Tools/Photos", icon: "document-open", description: "Open selection" };
a.saveActions([grouped, { ...grouped, name: "Preview" }, action]);
a.loadActions();
assert.deepEqual(a.customActionMenu(items, "").map((item) => item.label), ["Tools  ›", "Show"]);
assert.equal(a.customActionMenu(items, "Tools")[0].group, "Tools/Photos");
assert.deepEqual(a.customActionMenu(items, "Tools/Photos").map((item) => item.id), ["custom-0", "custom-1"]);
assert.equal(a.customActionMenu(items, "Tools/Photos")[0].description, "Open selection");
assert.deepEqual(a.customActionMenu([x], ""), []);
assert(a.actionProblem({ ...action, submenu: "Tools//Photos" }));

assert.equal(a.customActionMenu(items, "Tools/Photos")[0].icon, "document-open");
assert.equal(a.actionProblem(grouped), "");
for (const icon of ["../bad", "/usr/icon", ".hidden", "x".repeat(256)])
  assert.match(a.actionProblem({ ...grouped, icon }), /icon/);

a.saveActions([{ ...action, startup: true }]);
a.loadActions();
assert.equal(a.actions.value[0].startup, true);
assert.match(a.actionProblem({ ...action, startup: true, name: "a".repeat(256) }), /shorter/);
data = JSON.stringify([{ ...action, startup: "false" }, action]);
a.loadActions();
assert.deepEqual(a.actions.value, [{ ...action, id: "1" }]);

// Toolbar buttons keep their action through reordering, removal and renaming.
{
  data = JSON.stringify([
    action,
    { ...action, name: "Folder", types: "Folder", range: "" },
    { ...action, id: "1", name: "Taken" },
    { ...action, name: "Pair", types: "Folder" }
  ]);
  a.loadActions();
  assert.deepEqual(a.actions.value.map((item) => item.id), ["2", "3", "1", "4"]);
  assert.deepEqual(a.customFolderActions().map((item) => item.name), ["Folder"]);
  const [first, folder, taken] = a.actions.value;
  a.saveActions([{ ...folder, name: "Renamed" }, taken]);
  a.loadActions();
  assert.deepEqual(a.actions.value.map((item) => item.id), ["3", "1"]);
  const id = a.newActionId();
  assert.match(id, /^n[0-9]+$/);
  assert.notEqual(id, first.id);
}
