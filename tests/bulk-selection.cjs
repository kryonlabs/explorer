// Exercise off-page selections with the same callbacks as the native dialog.
const assert = require("node:assert/strict");
const bulk = require("./bulk-loader.js")();
const items = Array.from({ length: 12 }, (_, i) => ({
  name: `file${i}.txt`,
  kind: "file",
  path: `/folder/file${i}.txt`
}));
const state = {
  items,
  paths: items.map((item) => item.path),
  marked: [],
  page: 0,
  rule: { mode: "Number", first: "1", second: "1", part: "Name", option: "Suffix" }
};
function control(label) {
  function visit(node) {
    if (!node?.props || node.props.when === false) return;
    if (
      node.type === "button" &&
      (node.props["aria-label"] === label || node.children.includes(label))
    )
      return node.props;
    for (const child of node.children) {
      const found = visit(child);
      if (found) return found;
    }
  }
  const button = visit(bulk.batchView({ state, refresh() {} }));
  assert.ok(button && !button.disabled, label);
  return button;
}
control("Select file0.txt").onClick();
control("Next").onClick();
control("Next").onClick();
control("Select file11.txt").onClick();
control("Exclude selected (2)").onClick();
assert.equal(state.page, 1);
assert.deepEqual(
  state.paths,
  items.slice(1, 11).map((item) => item.path)
);
assert.deepEqual(state.items, items.slice(1, 11));
control("Select file10.txt").onKeyDown({ key: "a", ctrlKey: true });
assert.equal(state.marked.length, 10);
control("Select file10.txt").onKeyDown({ key: "Delete" });
assert.equal(state.page, 0);
assert.deepEqual(state.items, []);
assert.deepEqual(state.paths, []);
assert.deepEqual(state.marked, []);

// Replay controller transitions in ZX as well as isolated row callbacks.
const inspected = [];
const providers = {
  currentTab: () => ({ cwd: "/folder", showHidden: true }),
  isTrash: () => false,
  isTrashPath: () => false,
  readData: () => "Number",
  filesystem({ path }) {
    inspected.push(path);
    return { ok: true, entry: { name: "extra.txt", kind: "file" } };
  }
};
const controller = require("./bulk-loader.js")(() => providers, { "/folder": items });
controller.openBulkRenamer([items[0]]);
const key = { key: "O", ctrlKey: true };
assert.equal(controller.bulkKey({ ...key, shiftKey: true }), false);
assert.equal(controller.bulkKey(key), true);
assert.equal(controller.bulkKey(key), false);
controller.addBatchPaths(["/ignored"]);
assert.deepEqual(inspected, []);
controller.BulkRenamer().props.onCancel();
assert.equal(controller.pickingFiles(), false);
assert.equal(controller.bulkSignal().value, true);
controller.addBatchPaths(["/extra.txt", "/extra.txt", "/"]);
assert.doesNotMatch(JSON.stringify(controller.BulkRenamer()), /extra.txt/);
assert.deepEqual(inspected, ["/extra.txt"]);
controller.addBatchPaths(["/extra.txt"]);
assert.match(JSON.stringify(controller.BulkRenamer()), /extra-2.txt/);
controller.BulkRenamer().props.onCancel();
assert.equal(controller.bulkSignal().value, false);
