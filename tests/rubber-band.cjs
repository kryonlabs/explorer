// Exercise compiled listbox and cell handlers with a scrolled virtual list.
const assert = require("node:assert/strict");
const { dispatch } = require("./file-list-loader.js");
const { bandScrollTarget } = require("./band-loader.js");
// Both axes stop at the GTK adjustment limits, including the last partial page.
const viewport = { x: 10, y: 25, width: 350, height: 200 };
const content = { x: 5, y: -360, width: 805, height: 600 };
const outside = { clientX: -30, clientY: 300 };
assert.equal(bandScrollTarget(viewport, content, outside, true), 0);
assert.equal(bandScrollTarget(viewport, content, outside, false), 400);
assert.equal(bandScrollTarget(viewport, content, { clientX: 20, clientY: 27 }, false), -1);

function gesture(viewMode, index, steps) {
  const icons = viewMode === "icons", compact = viewMode === "compact";
  const area = { x: 100, y: 100, width: icons ? 416 : 396, height: compact ? 100 : 300 };
  const entries = Array.from("abcde", (name) => ({ name }));
  const cells = entries.map((_, i) => {
    const col = compact ? Math.floor(i / 3) : icons ? i % 3 : 0;
    const row = compact ? i % 3 : icons ? Math.floor(i / 3) : i;
    return { x: 100 + col * (compact ? 204 : 136) + (icons ? 34 : 10),
      y: 72 + row * (icons ? 97 : 28) + (icons ? 8 : 4),
      width: icons ? 64 : 50, height: icons ? 84 : 20 };
  });
  const tab = { id: "one", cwd: "/", viewMode, zoom: 0, focus: 1, anchor: 1,
    entries, selected: [true, true, false, false, false] };
  const out = dispatch({ tab, area, list: { ...area, y: 72 }, cells, index,
    chars: 20, icon: icons ? 64 : compact ? 20 : 24, time: 0, last: null,
    steps: [{ action: "tick" }, ...steps] });
  assert.deepEqual(out.effects[0], ["resetPrefix"]);
  return out;
}
const pointer = (kind, clientX, clientY, ctrlKey = false, shiftKey = false) => ({
  action: "onPointer" + kind, event: { button: 0, clientX, clientY, ctrlKey, shiftKey, pointerType: "mouse" }
});
const down = (...args) => pointer("Down", ...args);
const move = (...args) => pointer("Move", ...args);
const up = (...args) => pointer("Up", ...args);
function check(result, indices, pane = -1) {
  assert.deepEqual(result.tab.selected, Array.from("abcde", (_, i) => indices.includes(i)));
  assert.equal(result.outline.pane, pane);
}
let { results } = gesture("list", -1, [down(140, 260), move(140, 110),
  { action: "refresh", event: {} }, up(140, 140)]);
check(results[2], [1, 2, 3, 4], 0);
check(results[3], [2, 3, 4]);
assert.equal(results[3].tab.focus, 2);
for (const event of [{ id: "replacement" }, { revision: "changed" }, { path: "/new/a" }, { name: "renamed" }]) {
  check(gesture("list", -1, [down(140, 260), { action: "refresh", event }, move(140, 110)]).results.at(-1), []);
}
results = gesture("compact", -1, [down(130, 152, true), move(450, 110, true),
  move(130, 110, true), pointer("Cancel")]).results;
assert.equal(results[0].layout.rows, 3);
check(results[2], [0, 2, 4], 0);
check(results[3], [0, 2], 0);
check(results[4], [0, 1]);
results = gesture("icons", -1, [down(430, 300, false, true), move(430, 120, false, true),
  move(240, 120, true), { action: "onKeyDown", event: { key: "Escape" } }]).results;
check(results[2], [0, 1, 2], 0);
check(results[3], [0, 2, 4], 0);
check(results[4], [0, 1]);
function row(steps, indices) {
  const out = gesture("list", 1, steps);
  assert.deepEqual(out.effects, [["resetPrefix"]]);
  check(out.results.at(-1), indices);
}
row([down(101, 115, true), move(200, 140, true), up(200, 140, true)], [0, 2]);
row([down(350, 115), up(350, 115)], []);
row([down(350, 115), move(145, 142), up(145, 142)], [1, 2]);
assert.deepEqual(gesture("list", 1, [down(140, 115), move(240, 140)]).effects,
  [["resetPrefix"], ["moveDrag"]]);

// Keep the hover timer alive across frames and cancel it on leave or refresh.
function compactEvents(...steps) {
  const area = { x: 0, y: 0, width: 396, height: 200 };
  const tab = { id: "one", cwd: "/", viewMode: "compact", focus: 0, anchor: 0,
    entries: [{ name: "a" }, { name: "b" }], selected: [true, false] };
  return dispatch({ tab, area, list: area, index: 1, delay: 250, single: true,
    icon: 20, chars: 32, time: 100, steps });
}
const enter = pointer("Enter", 100, 44);
const almost = { action: "tick", elapsed: 249 };
const due = { action: "tick", elapsed: 1 };
assert.deepEqual(compactEvents(enter, almost).effects, []);
assert.deepEqual(compactEvents(enter, almost, due, due).effects, [["clickRow", 1, false, false]]);
assert.deepEqual(compactEvents(enter, almost, pointer("Leave"), due).effects, []);
assert.deepEqual(compactEvents(enter, almost, { action: "refresh", event: {} }, due).effects, []);
const prefix = "x".repeat(31) + "🌿";
assert.equal(compactEvents({ action: "name", event: prefix + "abc" }).results[0], prefix + "…");

// Three icon columns and the trailing gutter fit exactly. Losing a pixel drops the last column,
// keeping the remaining cells at their zoom width instead of stretching them.
const { listMetrics, compactMetrics } = require("./band-loader.js");
assert.deepEqual(listMetrics("icons", 416, 64, false), {
  width: 136, columns: 3, icon: 64, height: 97, mounted: 80, inset: 0
});
assert.equal(listMetrics("icons", 415, 64, false).columns, 2);
assert.equal(listMetrics("icons", 415, 64, false).width, 136);
assert.equal(listMetrics("icons", 80, 1024, false).icon, 72);
assert.equal(listMetrics("icons", 640, 48, true).columns, 3);
// Column and row advances measured with Thunar 4.20.2 on a private display.
for (const [size, width] of [[16,56], [24,72], [32,80], [48,120], [64,136],
  [96,136], [128,136], [160,270], [192,270], [256,270], [512,538], [1024,1074]]) {
  const m = listMetrics("icons", 2400, size, false);
  assert.equal(m.width, width);
  assert.equal(m.icon, size);
  assert.equal(m.height, size + 33);
}
assert.equal(listMetrics("icons", 80, 1024, false).inset, 0);
assert.equal(listMetrics("icons", 564, 256, false).columns, 1);
assert.equal(listMetrics("icons", 578, 256, false).columns, 2);
assert.equal(listMetrics("icons", 578, 256, false).inset, 15);
assert.equal(listMetrics("list", 396, 24, false).height, 28);
const compact = listMetrics("compact", 396, 20, false);
assert.deepEqual(compactMetrics({ x: 100, width: 396, height: 100 }, { x: -110 }, 20, compact), {
  rows: 3, width: 204, first: 1, end: 3
});
console.log("File layout and rubber-band selection passed");
