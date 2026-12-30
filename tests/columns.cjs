const assert = require("node:assert/strict");
const columns = require("./columns-loader.js")();
const { columnDefaults } = require("./band-loader.js");
const defaults = columnDefaults();
const saved = [];
let focused = false;
const areas = { "explorer-files-1": { width: 220 } };
const host = {
  layout: { value: defaults },
  editing: { value: 1 },
  automatic: { value: false },
  fitted: { value: [[], []] },
  folders: ["", ""],
  bounds: (name) => areas[name],
  focusFiles: () => {
    focused = true;
  },
  save: (rows) => saved.push(rows),
  saveAutomatic: (enabled) => assert.equal(enabled, host.automatic.value)
};
columns.initializeColumns(host);
const editor = () => columns.ColumnEditor({ pane: 1 });
function button(label) {
  const queue = [editor()];
  for (const item of queue) {
    if (!item?.props) continue;
    if (
      item.type === "button" &&
      (item.props["aria-label"] === label || item.children.includes(label))
    )
      return item.props;
    queue.push(...item.children);
  }
  assert.fail(label);
}
assert.equal(columns.ColumnEditor({ pane: 0 }).props.when, false);
assert.equal(editor().props.when, true);
assert.equal(button("Name").disabled, true);
assert.equal(button("Move Name left").disabled, true);
assert.equal(button("Move Created right").disabled, true);
assert.equal(button("Narrow Extension").disabled, true);
button("Extension").onClick();
assert.equal(button("Extension")["aria-pressed"], true);
button("Widen Extension").onClick();
button("Move Extension left").onClick();
assert.deepEqual(saved.at(-1)[3], { id: 4, visible: true, width: 17 });
button("Reset").onClick();
assert.deepEqual(saved.at(-1), defaults);

// Retain the press-time baseline across header rerenders and only save on release.
const divider = () =>
  columns.Divider({ pane: 1, id: 0, rightId: 1, percent: 42, inset: 20 }).props;
const writes = saved.length;
assert.equal(divider().onPointerDown({ button: 2, clientX: 100 }), false);
assert.equal(divider().onPointerMove({ clientX: 90 }), false);
assert.equal(divider().onPointerDown({ button: 0, clientX: 100 }), true);
divider().onPointerMove({ clientX: 140 });
assert.equal(host.layout.value[0].width, 52);
divider().onPointerMove({ clientX: 90 });
assert.equal(host.layout.value[0].width, 37);
divider().onPointerCancel();
assert.deepEqual(host.layout.value, defaults);
assert.equal(saved.length, writes);

button("Automatically expand columns as needed").onClick();
assert.equal(button("Widen Name").disabled, true);
const tab = { viewMode: "list", id: 2, zoom: 1, cwd: "/", entries: [{ depth: 3 }] };
areas["explorer-width-1-0-0"] = { width: 100.5 };
assert.equal(columns.fitColumns(1, tab, 0, 1, 16), true);
assert.equal(host.fitted.value[1][0], 213);
assert.equal(columns.fitColumns(1, tab, 1, 2, 16), false);
assert.equal(columns.fitColumns(0, tab, 0, 1, 16), true);
assert.equal(host.fitted.value[0][0], 68);
assert.equal(host.fitted.value[1][0], 213);
assert.equal(columns.fitColumns(1, { ...tab, cwd: "/other" }, 1, 2, 16), true);
assert.equal(host.fitted.value[1][0], 68);
assert.equal(editor().props.onKeyDown({ key: "Enter" }), false);
assert.equal(editor().props.onKeyDown({ key: "Escape" }), true);
assert.equal(editor().props.when, false);
assert.equal(focused, true);
