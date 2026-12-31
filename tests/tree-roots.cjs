const assert = require("node:assert/strict");
const run = require("./compiled-fixture.js")("tree");
const directory = (path, ...names) => ({path, entries: names.map(name => ({name, kind: "dir"}))});
const input = {
  signals: {treeVisible: {value: true}, sidebarVisible: {value: true},
    homeDirectory: "/home", visible: {value: [true]}, treeSize: {value: 16},
    treeLines: {value: false}, treeEmblems: {value: false}, symbolicSidebar: {value: false}},
  tab: {cwd: "/home/Notes"}, icons: {}, hidden: {}, boxes: {},
  directories: {"/": directory("/", "home", "outside"), "/home": directory("/home", "Notes")}
};
function invoke(op, home, index, arg) {
  const {output, effects} = run(JSON.stringify({...input, op, home, index, arg}));
  input.state = output.state;
  return {view: output.result, effects};
}
function items(home) {
  return invoke("render", home).view.children.map(row => row.children.find(child => child.props.role === "treeitem").props);
}
function key(home, row, key) {
  return invoke("event", home, items(home)[row].onKeyDown, {key}).effects;
}
invoke("tickTree", false, 0, 1000);
assert.equal(items(true)[1]["aria-selected"], true);
assert.equal(items(false).length, 1);
key(false, 0, "ArrowRight");
key(false, 1, "ArrowRight");
const alias = items(false)[2];
assert.notEqual(alias.id, items(true)[1].id);
assert.equal(alias["aria-selected"], false);
assert.deepEqual(key(false, 2, "ArrowLeft"), [["focus", items(false)[1].id]]);
assert.deepEqual(key(true, 1, "ArrowLeft"), [["focus", items(true)[0].id]]);
assert.deepEqual(key(true, 0, "ArrowLeft"), [["close", "/home"]]);
assert.equal(items(false)[2].id, alias.id);
assert.equal(items(true).length, 1);
