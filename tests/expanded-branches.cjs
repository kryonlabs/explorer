const assert = require("node:assert/strict");
const events = [];
const host = {
  tickDirectory(dir, time) {
    events.push(["tick", dir.path, time]);
    return dir.path === "/a";
  },
  closeDirectory(dir) {
    events.push(["close", dir.path]);
  },
  refreshDirectory(dir) {
    events.push(["refresh", dir.path]);
  },
  openDirectory(path, options) {
    events.push(["open", path, options]);
    return { path };
  }
};
const model = require("./model-loader.js")(host);
model.bindModel({
  caseSensitive: { value: false },
  foldersFirst: { value: true }
});
const expanded = require("./controller-loader.js")(
  "expanded",
  host,
  undefined,
  (name) => (name === "./model.c" ? model : host)
);
const branch = (path, id, entries = []) => ({
  directory: { path, entries },
  id,
  hidden: true
});
const a = branch("/a", "1", [{ kind: "directory", name: "b", id: "2" }]);
const b = branch("/a/b", "2", [{ kind: "file", name: "leaf" }]);
const failed = branch("/failed", "3");
failed.directory.error = "Denied";
const tab = {
  cwd: "/",
  sortMode: "name",
  showHidden: true,
  branches: [b, a, failed, branch("/link", "4"), branch("/changed", "old")]
};
const roots = ["a", "failed", "link", "changed"].map((name, i) => ({
  name,
  kind: "dir",
  link: i === 2,
  id: ["1", "3", "4", "new"][i]
}));
const rows = expanded.expandedRows(tab, roots);
assert.equal(rows[0], roots[0]);
assert.equal(rows[2].path, "/a/b/leaf");
assert.equal(rows[2].depth, 2);
assert.deepEqual(tab.branches, [a, b]);
assert.deepEqual(events.splice(0), [
  ["close", "/failed"],
  ["close", "/link"],
  ["close", "/changed"]
]);
assert.equal(expanded.tickBranches(tab, 42), true);
assert.deepEqual(events.splice(0), [
  ["tick", "/a", 42],
  ["tick", "/a/b", 42]
]);
b.hidden = false;
expanded.refreshBranches(tab, false);
assert.deepEqual(events.splice(0), [
  ["refresh", "/a"],
  ["close", "/a/b"],
  ["open", "/a/b", { hidden: true, watch: false }]
]);
assert.equal(b.hidden, true);
expanded.closeBranches(tab);
assert.deepEqual(events, [
  ["close", "/a"],
  ["close", "/a/b"]
]);
assert.equal(expanded.expandedRows(tab, roots), roots);
