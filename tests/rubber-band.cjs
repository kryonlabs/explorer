// Exercise the actual listbox and cell handlers with a scrolled virtual list.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("../../../ziran/ziran/node_modules/typescript");
const signal = (value) => ({ value });
const tabs = signal([]);
const currentTab = () => tabs.value[0];
const area = { x: 100, y: 100, width: 396, height: 300 };
let drags = 0;
const host = {
  signal,
  fileRow: (_, width, handlers) => handlers,
  file_label: () => null,
  // Physical renderer allocations in the scrolled fixture, in window coordinates.
  file_hit(pane, index, x, y, w, h) {
    const mode = currentTab().viewMode;
    const icons = mode === "icons";
    const compact = mode === "compact";
    const col = compact ? Math.floor(index / 3) : icons ? index % 3 : 0;
    const row = compact ? index % 3 : icons ? Math.floor(index / 3) : index;
    const left = 100 + col * (compact ? 204 : 132) + (icons ? 34 : 10);
    const top = 72 + row * (icons ? 93 : 28) + (icons ? 8 : 4);
    return (
      x < left + (icons ? 52 : 50) &&
      x + w > left &&
      y < top + (icons ? 72 : 20) &&
      y + h > top
    );
  },
  showThumbnail: () => false,
  showHighlights: signal(true),
  showEmblems: signal(true),
  tabs,
  active: signal(0),
  activePane: signal(0),
  currentTab,
  paneTab: currentTab,
  activatePane() {},
  selectTab() {},
  clearSelection() {
    tabs.value = [
      { ...currentTab(), selected: currentTab().selected.map(() => false) }
    ];
  },
  bounds(id) {
    if (id === "explorer-list-0") return { ...area, y: 72 };
    if (id.startsWith("explorer-entry-")) return { ...area, height: 28 };
    return area;
  },
  visibleColumns: () => [],
  autoColumns: signal(false),
  fitColumns: () => false,
  ZOOM_LEVELS: [52],
  iconSize: (tab) => (tab.viewMode === "icons" ? 52 : 20),
  beside: signal(false),
  clearCounts() {},
  folderCounts: signal(false),
  serverFolderCounts: signal(false),
  compactChars: signal(20),
  offset: (name, start, count) => Math.min(name.length, count),
  expandable: signal(true),
  VirtualList: "virtual",
  requestArtwork() {},
  entryPath: (_, entry) => entry.name,
  entryType: () => "File",
  fileMark: () => ({}),
  emblemText: () => "",
  artwork() {},
  beginDrag() {},
  moveDrag() {
    drags++;
  },
  endDrag: () => false
};
host.file_band_hit = host.file_hit;
const modules = {};
function load(name) {
  if (name === "./rename.c" || name === "./rename-plan.c")
    return require("./rename-loader.js");
  const source = fs.readFileSync(`${__dirname}/../src/${name}`, "utf8");
  const code = ts.transpileModule(source, {
    fileName: name,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      jsxFactory: "element"
    }
  }).outputText;
  const exports = {};
  const element = (type, props, ...children) => ({ type, ...props, children });
  new Function("require", "exports", "element", code)(
    (id) => modules[id] || host,
    exports,
    element
  );
  return exports;
}
modules["./file-type.c"] = require("./band-loader.js");
modules["./column-model.c"] = require("./band-loader.js");
modules["./list-layout.c"] = require("./band-loader.js");
modules["./list-input.c"] = require("./band-loader.js");
modules["./click"] = load("click.ts");
modules["./rubber-band.c"] = require("./band-loader.js");
host.searchKey = load("model.ts").searchKey;
const typing = load("typeahead.ts");
modules["./typeahead"] = typing;
const view = load("file-list.tsx");
const { bandScrollTarget } = modules["./rubber-band.c"];
// Both axes stop at the GTK adjustment limits, including the last partial page.
const viewport = { x: 10, y: 25, width: 350, height: 200 };
const content = { x: 5, y: -360, width: 805, height: 600 };
const outside = { clientX: -30, clientY: 300 };
assert.equal(bandScrollTarget(viewport, content, outside, true), 0);
assert.equal(bandScrollTarget(viewport, content, outside, false), 400);
assert.equal(bandScrollTarget(viewport, content, { clientX: 20, clientY: 27 }, false), -1);
const rows = () => view.FileList({ pane: 0 }).children[2];
const event = (clientX, clientY, ctrlKey = false, shiftKey = false) => ({
  button: 0,
  clientX,
  clientY,
  ctrlKey,
  shiftKey,
  pointerType: "mouse"
});
function reset(viewMode) {
  tabs.value = [
    {
      id: "one",
      cwd: "/",
      viewMode,
      zoom: 0,
      focus: 1,
      anchor: 1,
      entries: Array.from("abcde", (name) => ({ name })),
      selected: [true, true, false, false, false]
    }
  ];
  view.tickFileList(0);
  return rows();
}
const check = (indices) =>
  assert.deepEqual(
    currentTab().selected,
    Array.from("abcde", (_, i) => indices.includes(i))
  );
function startTyping() {
  const tab = currentTab();
  let match = -1;
  typing.typeahead({ key: "b" }, tab.entries, tab.focus, (index) => {
    match = index;
  });
  assert.equal(match, 1);
  assert.ok(typing.typeaheadHint.value);
}
let box = reset("list");
startTyping();
box.onPointerDown(event(140, 260));
assert.equal(typing.typeaheadHint.value, "");
box.onPointerMove(event(140, 110));
check([1, 2, 3, 4]);
assert.equal(rows().children[2].when, true);
// A directory reread with the same rows must not end the drag.
tabs.value = [
  { ...currentTab(), entries: currentTab().entries.map((e) => ({ ...e })) }
];
box.onPointerUp(event(140, 140));
check([2, 3, 4]);
assert.equal(currentTab().focus, 2);
assert.equal(rows().children[2].when, false);
for (const changed of [
  { id: "replacement" },
  { revision: "changed" },
  { path: "/new/a" },
  { name: "renamed" }
]) {
  box = reset("list");
  box.onPointerDown(event(140, 260));
  const entries = currentTab().entries.slice();
  entries[0] = { ...entries[0], ...changed };
  tabs.value = [{ ...currentTab(), entries }];
  box.onPointerMove(event(140, 110));
  check([]);
  assert.equal(rows().children[2].when, false);
}
area.height = 100;
box = reset("compact");
assert.equal(view.compactLayout.value[0].rows, 3);
box.onPointerDown(event(130, 152, true));
box.onPointerMove(event(450, 110, true));
check([0, 2, 4]);
box.onPointerMove(event(130, 110, true));
check([0, 2]);
box.onPointerCancel();
check([0, 1]);
area.height = 300;
area.width = 404;
box = reset("icons");
box.onPointerDown(event(430, 300, false, true));
box.onPointerMove(event(430, 120, false, true));
check([0, 1, 2]);
box.onPointerMove(event(240, 120, true));
check([0, 2, 4]);
box.onKeyDown({ key: "Escape" });
check([0, 1]);
area.width = 396;
box = reset("list");
const cell = box.children[1].render(1).children[0][0];
const row = cell.type(cell);
startTyping();
row.onPointerDown(event(101, 115, true));
assert.equal(typing.typeaheadHint.value, "");
row.onPointerMove(event(200, 140, true));
row.onPointerUp(event(200, 140, true));
check([0, 2]);
assert.equal(drags, 0);
// A press in unused row space clears selection and never starts a file drag.
row.onPointerDown(event(350, 115));
row.onPointerUp(event(350, 115));
check([]);
row.onPointerDown(event(350, 115));
row.onPointerMove(event(145, 142));
row.onPointerUp(event(145, 142));
check([1, 2]);
assert.equal(drags, 0);
row.onPointerDown(event(140, 115));
row.onPointerMove(event(240, 140));
assert.equal(drags, 1);

// Three icon columns and the trailing gutter fit exactly. Losing a pixel drops the last column,
// keeping the remaining cells at their zoom width instead of stretching them.
const { listMetrics, compactMetrics } = modules["./list-layout.c"];
assert.deepEqual(listMetrics("icons", 404, 52, false), {
  width: 132, columns: 3, icon: 52, height: 93, mounted: 68
});
assert.equal(listMetrics("icons", 403, 52, false).columns, 2);
assert.equal(listMetrics("icons", 403, 52, false).width, 132);
assert.equal(listMetrics("icons", 80, 1024, false).icon, 32);
assert.equal(listMetrics("icons", 640, 52, true).columns, 3);
const compact = listMetrics("compact", 396, 20, false);
assert.deepEqual(compactMetrics({ x: 100, width: 396, height: 100 }, { x: -110 }, 20, compact), {
  rows: 3, width: 204, first: 1, end: 3
});
console.log("File layout and rubber-band selection passed");
