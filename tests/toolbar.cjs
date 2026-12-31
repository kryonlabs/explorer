const assert = require("node:assert/strict");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
const ziran = join(__dirname, "../../../ziran/ziran/ziran");
const fixture = fs.mkdtempSync(
  join(require("node:os").tmpdir(), "explorer-toolbar-")
);
process.on("exit", () => fs.rmSync(fixture, { recursive: true, force: true }));
const image = join(fixture, "toolbar.zx");
execFileSync(ziran, [
  "build",
  join(__dirname, "toolbar-call.ts"),
  "--target",
  "zx",
  "-o",
  image
]);
const model = {};
for (const op of [
  "actionPrefix",
  "toolbarDefaults",
  "toolLabel",
  "changeTool",
  "withActions",
  "decodeToolbar",
  "encodeToolbar"
]) {
  model[op] = (...args) =>
    JSON.parse(
      execFileSync(ziran, ["run", image, "--", JSON.stringify({ op, args })], {
        encoding: "utf8"
      })
    );
}
let data = "[]";
const host = {
  signal: (value) => ({ value }),
  readData: () => data,
  writeData: (ns, key, text) => {
    assert.equal(ns, "explorer");
    assert.equal(key, "toolbar");
    data = text;
  }
};
const state = require("./controller-loader.js")("toolbar-state", host, "toolbarSignal", () => model);
const t = { ...model, ...state, toolbar: state.toolbarSignal() };
const original = t.toolbarDefaults();
for (const [id, label] of [["Up", "Open Parent"], ["Detailed list", "List View"],
                           ["New tab", "New Tab"], ["Home", "Home"]]) {
  assert.equal(t.toolLabel(id), label);
  assert.equal(t.decodeToolbar(JSON.stringify([{ id, visible: true }]))[0].id, id);
}
assert.deepEqual(original.filter(tool => tool.visible).map(tool => tool.id),
  ["Back", "Forward", "Up", "Home", "Location", "Search"]);
for (const id of ["Reload", "Icons", "Detailed list"]) {
  const saved = model.decodeToolbar(JSON.stringify([{ id, visible: true }]));
  assert.deepEqual(saved[0], { id, visible: true });
}
assert.deepEqual(original.slice(0, 5).map(tool => tool.id), ["Menu", "Back", "Forward", "Up", "Home"]);
let next = t.changeTool(original, 1, 0);
next = t.changeTool(next, 4, -1);
next = t.changeTool(next, 9, 0);
assert.equal(next[1].visible, false);
assert.equal(next[3].id, "Home");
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
assert.deepEqual(t.toolbar.value[0], { id: "Location", visible: false });
assert.equal(t.toolbar.value.length, original.length);
assert.equal(t.changeTool(t.toolbar.value, 0, 0)[0].visible, true);
assert.deepEqual(t.changeTool(original, 0, 0), original);

for (const id of [
  "New window",
  "Zoom out",
  "Normal size",
  "Zoom in",
  "View switcher"
]) {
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

for (const malformed of ["[", "null", "{}", '[{"id":"Home","visible":1}]']) {
  data = malformed;
  t.loadToolbar();
  assert.deepEqual(t.toolbar.value, original);
}
