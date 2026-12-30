const assert = require("node:assert/strict");
const { dispatch } = require("./drag-loader.js");
const down = { op: "down", button: 0, index: 2, clientX: 20, clientY: 20 };
const up = { op: "up" };
const move = { op: "move", clientX: 15, clientY: 24 };
const out = dispatch({
  caps: { drag: true, drop: true }, drop: { ok: false, error: "empty" },
  tab: { selected: [true, false, true], entries: ["/a", "/b", "/c"].map(path => ({ path })) },
  steps: [{}, down, move, up, down, { ...move, clientY: 25 }, move, up, { ...down, button: 2 }, up]
});
assert.deepEqual(out.results, [false, false, true, true, false, false, false]);
assert.deepEqual(out.effects, [["acceptSaves"], ["activatePane", 0], ["startDrag", ["/a", "/c"]]]);
const blocked = dispatch({ caps: { drop: true }, signals: { dialog: { value: { kind: "rename" } }, bulkOpen: { value: false } },
  drop: { ok: true, save: "draft.txt" }, steps: [{}] });
assert.deepEqual(blocked.results, [false]);
assert.deepEqual(blocked.effects, [["acceptSaves"], ["saveDrop", null]]);
