const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("../../../ziran/ziran/node_modules/typescript");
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
const source = fs.readFileSync(`${__dirname}/../src/toolbar.ts`, "utf8");
const t = {};
new Function(
  "require",
  "exports",
  ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022
    }
  }).outputText
)((name) => (name === "./toolbar.c" ? model : host), t);
const original = t.toolbarDefaults();
assert.deepEqual(original.filter(tool => tool.visible).map(tool => tool.id),
  ["Back", "Forward", "Up", "Home", "Location", "Search"]);
for (const id of ["Reload", "Icons", "Detailed list"]) {
  const saved = model.decodeToolbar(JSON.stringify([{ id, visible: true }]));
  assert.deepEqual(saved[0], { id, visible: true });
}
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

for (const id of [
  "Menu",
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
