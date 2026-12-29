const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("../../../ziran/ziran/node_modules/typescript");
let data = "[]";
const host = {
  signal: (value) => ({ value }),
  parseJson: (text) => ({ ok: true, value: JSON.parse(text) }),
  readData: () => data,
  writeData: (ns, key, text) => {
    assert.equal(ns, "explorer");
    assert.equal(key, "toolbar");
    data = text;
  }
};
const source = fs.readFileSync(`${__dirname}/../src/toolbar.ts`, "utf8");
const t = {};
new Function(
  "require",
  "exports",
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
)(() => host, t);
const original = t.toolbarDefaults();
let next = t.changeTool(original, 0, 0);
next = t.changeTool(next, 4, -1);
next = t.changeTool(next, 9, 0);
assert.equal(next[0].visible, false);
assert.equal(next[3].id, "Location");
assert.equal(next[9].visible, true);
assert.deepEqual(t.toolbar.value, original);
t.saveToolbar(next);
t.toolbar.value = [];
t.loadToolbar();
assert.deepEqual(t.toolbar.value, next);
data = JSON.stringify([
  null,
  { id: "Unknown", visible: true },
  { id: "Location", visible: false },
  { id: "Location", visible: true }
]);
t.loadToolbar();
assert.deepEqual(t.toolbar.value[0], { id: "Location", visible: true });
assert.equal(t.toolbar.value.length, original.length);
assert.deepEqual(t.changeTool(t.toolbar.value, 0, 0), t.toolbar.value);

for (const id of ["Menu", "New window", "Zoom out", "Normal size", "Zoom in", "View switcher"]) {
  const index = original.findIndex((tool) => tool.id === id);
  assert.equal(original[index].visible, false);
  t.saveToolbar(t.changeTool(original, index, 0));
  t.loadToolbar();
  assert.equal(t.toolbar.value[index].visible, true);
}

// Custom actions join the saved order and leave with their action.
{
  const custom = t.withActions(original, ["7", "9"]);
  assert.deepEqual(custom.slice(-2), [
    { id: "action:7", visible: false },
    { id: "action:9", visible: false }
  ]);
  let order = t.changeTool(custom, custom.length - 1, 0);
  order = t.changeTool(order, order.length - 1, -1);
  t.saveToolbar(order);
  t.loadToolbar();
  assert.deepEqual(t.toolbar.value, order);
  assert.deepEqual(t.withActions(order, ["7", "9"]), order);
  const removed = t.withActions(order, ["9"]);
  assert.equal(removed.length, original.length + 1);
  assert.deepEqual(removed.at(-1), { id: "action:9", visible: true });
  data = JSON.stringify([{ id: 4, visible: true }]);
  t.loadToolbar();
  assert.deepEqual(t.toolbar.value, original);
}
