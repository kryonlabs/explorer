const assert = require("node:assert/strict");
const { listKeyAction, compactWheelTarget, listClick, prefixExpired, prefixKey } = require("./band-loader.js");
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
for (const mode of ["list", "icons", "compact"]) {
  const action = (key, flags = {}) => listKeyAction({ key, ...flags }, mode);
  assert.equal(action("PageDown", { ctrlKey: true }), "pass");
  assert.equal(action("ArrowUp", { altKey: true }), "pass");
  assert.equal(action("ArrowDown", { shiftKey: true }), "move");
  assert.equal(action("F10", { shiftKey: true }), "menu");
  assert.equal(action("F10", { shiftKey: true, ctrlKey: true }), "pass");
  assert.equal(action("ArrowLeft"), mode === "list" ? "tree" : "move");
  assert.equal(action(" ", { shiftKey: true }), mode === "list" ? "consume" : "space");
  assert.equal(action("Enter", { ctrlKey: true }), "open");
}
const wheel = (deltaY, options = {}, x = 50, width = 600) =>
  compactWheelTarget({ x: 100, width: 250 }, { x, width }, { deltaX: 0, deltaY, ...options });
assert.equal(wheel(32), 82);
assert.equal(wheel(-72), 0);
assert.equal(wheel(520), 350);
assert.equal(wheel(-20, {}, 100), -1);
assert.equal(wheel(40, {}, -250), -1);
assert.equal(wheel(40, {}, 100, 250), -1);
for (const opts of [{ ctrlKey: true }, { altKey: true }, { deltaX: -48 }])
  assert.equal(wheel(32, opts), -1);
console.log("Click pairing, filename search and compact scrolling checks passed");
