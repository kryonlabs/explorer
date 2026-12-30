const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const run = process.argv[2]
  ? (input) => JSON.parse(execFileSync(process.argv[2], [input], { encoding: "utf8" }))
  : require("./compiled-fixture.js")("network-rules");
const call = (op, ...args) => run(JSON.stringify({ op, args }));
const move = { op: "moveRemote", merge: true };
assert.equal(call("pausable", move), true);
assert.equal(call("pausable", { op: "moveRemote" }), false);
assert.equal(call("hasMoveHistory", move), true);
assert.equal(call("hasMoveHistory", { op: "restoreMove" }), true);
assert.equal(call("historyAction", move), "Move");
assert.equal(call("historyAction", move, { templateRevision: "" }), "Create document");
assert.equal(
  call("queuedServerLabel", [
    { request: { op: "upload", source: "/a", uri: "dav://host/" } }
  ]),
  "Copy · 1 · /a → dav://host/"
);
const item = { uri: "a", canChmod: true, mode: 0, revision: "r", canTrash: true };
assert.equal(call("canTrashItems", [item, {}]), false);
assert.equal(call("canEditServerPermissions", [item]), true);
assert.equal(call("canEditServerPermissions", [{ ...item, link: true }]), false);
assert.deepEqual(
  call("selectedLocations", { remote: { selected: { a: true, b: false } } }, [
    { uri: "b" },
    item
  ]),
  ["a"]
);
console.log("Network rules passed");
