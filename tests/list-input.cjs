const assert = require("node:assert/strict");
const { listClick, prefixExpired, prefixKey } = require("./band-loader.js");
const item = { tab: "a", path: "/folder", pane: 0 };
const first = listClick(null, item, {}, 1000);
assert.equal(first.repeat, false);
const pair = listClick(first.next, item, {}, 1499);
assert.deepEqual(pair, { repeat: true, next: null });
assert.equal(listClick(pair.next, item, {}, 1500).repeat, false);
for (const time of [999, 1500])
  assert.equal(listClick(first.next, item, {}, time).repeat, false);
for (const change of [{ pane: 1 }, { tab: "b" }, { path: "/other" }])
  assert.equal(listClick(first.next, { ...item, ...change }, {}, 1001).repeat, false);
for (const modifier of ["ctrlKey", "altKey", "shiftKey"])
  assert.deepEqual(listClick(first.next, item, { [modifier]: true }, 1001), {
    repeat: false, next: null
  });
const tab = { id: "a", cwd: "/", searchQuery: "" };
const rows = [{ uri: "sftp://test/Été", name: "Été" }];
const result = prefixKey(null, tab, { key: "e" }, rows, -1, 1000);
assert.equal(result.index, 0);
assert.equal(prefixExpired(result.state, tab, false, 5999), false);
assert.equal(prefixExpired(result.state, tab, false, 6000), true);
assert.equal(prefixExpired(result.state, tab, false, 999), true);
assert.equal(prefixExpired(result.state, tab, true, 1001), true);
for (const change of [{ id: "b" }, { cwd: "/other" }, { searchQuery: "x" }])
  assert.equal(prefixExpired(result.state, { ...tab, ...change }, false, 1001), true);
const replacement = [{ ...rows[0], uri: "sftp://test/other/Été" }];
assert.equal(prefixKey(result.state, tab, { key: "Enter" }, replacement, 0, 1001).consumed, true);
console.log("Click pairing and filename search checks passed");
