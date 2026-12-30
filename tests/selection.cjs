// Exercise the compiled selection policies with the same gestures on each model.
const assert = require("node:assert/strict");
const { localSelection, remoteSelection } = require("./band-loader.js");
const rows = ["a", "b", "c", "d", "e"].map((uri) => ({ uri }));
for (const viewMode of ["list", "compact", "icons"]) {
  const details = viewMode === "list";
  let local = { selected: rows.map(() => false), focus: 0, anchor: -1 };
  let server;
  function check(mode, index, ctrl, shift, expected) {
    local = localSelection({ ...local, viewMode }, mode, index, ctrl, shift);
    server = remoteSelection(rows, server, details, mode, index, ctrl, shift);
    const flags = rows.map(({ uri }) => expected.includes(uri));
    assert.deepEqual(local.selected, flags);
    assert.deepEqual(rows.map(({ uri }) => !!server.selected[uri]), flags);
    assert.equal(server.focus, rows[local.focus].uri);
  }
  check("row", 1, false, false, "b");
  check("focus", 3, true, true, "b");
  check("row", 4, false, true, details ? "bcde" : "de");
  check("row", 0, true, true, "abcde");
  check("row", 2, true, false, "abde");
  check("invert", -1, false, false, "c");
  check("all", -1, false, false, "abcde");
  check("none", -1, false, false, "");
  check("row", 0, false, true, "abc");
}
// Ignore vanished items and resolve the old anchor by URI after reordering.
const reordered = [rows[3], rows[0], rows[2]];
const old = { selected: { e: true }, anchor: "d", focus: "e" };
const range = remoteSelection(reordered, old, true, "row", 1, true, true);
assert.deepEqual(range, { selected: { d: true, a: true }, focus: "a", anchor: "d" });
console.log("Local and mounted selection passed");
