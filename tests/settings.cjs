// Exercise the portable dialog and its persistence through the native fixture.
const assert = require("node:assert/strict");
const preferences = require("./preferences-loader.js");
const signal = value => ({ value });
const tab = { id: 1, cwd: "/", viewMode: "icons", sortMode: "name",
  sortReverse: false, showHidden: false, zoom: 3, zoomLevels: [3, 2, 1] };
let saved = { singleClick: true, hover: 250, thumbnailLimit: 1 };
let edits = 0;
function boot() {
  const core = preferences();
  // Let the application supply the settings map. Each external controller
  // only needs to supply writable signals for this isolated dialog.
  let bindings;
  const store = new Proxy({ ZOOM_LEVELS: [] }, {
    get: (target, key) => target[key] ??= signal(false)
  });
  const modules = new Proxy({
    initializeStore: () => store, geometryState: () => store,
    loadPreferences: value => { bindings = value; }
  }, { get: (target, key) => target[key] ?? (() => signal(false)) });
  const state = require("./controller-loader.js")("preferences-state",
    { signal }, "preferenceState", () => modules);
  state.preferenceState();
  state.initializePreferences();
  core.loadPreferences({ ...bindings, currentTab: () => tab, tabs: signal([tab]),
    active: signal(0), zoomDefaults: tab.zoomLevels, zoomCount: 12,
    dateStyles: ["ISO"], copyModes: [], intermediateModes: [],
    hiddenDevices: signal([]), savedDeviceKeys: () => [], desktopCapabilities: () => ({}),
    category: signal("Display"), actions: signal([]), preferencesOpen: signal(true),
    toolbarEditing: signal(false), managing: signal(false), editingShortcuts: signal(false),
    splitRatio: signal(50), loadActions() {}, loadShortcuts() {}, loadToolbar() {},
    read: (key, fallback) => key === "preferences" ? JSON.stringify(saved) : fallback,
    write(key, text) { assert.equal(key, "preferences"); saved = JSON.parse(text); },
    beginShortcuts() { edits++; }
  });
  function lookup(node, label) {
    if (node.props.when === false) return;
    if (node.type === "button" && node.children.includes(label)) return node;
    for (const child of node.children ?? []) {
      if (!child?.props) continue;
      const found = lookup(child, label);
      if (found) return found;
    }
  }
  return label => {
    const item = lookup(core.Preferences(), label);
    assert.ok(item, label);
    return item.props;
  };
}
let button = boot();
button("Smaller limit").onClick();
assert.equal(saved.thumbnailLimit, 0.5);
button = boot();
assert.equal(button("Smaller limit").disabled, true);
assert.equal(button("512 KiB").disabled, false);
for (const label of ["1 MiB", "4 MiB", "10 MiB", "16 MiB", "32 MiB", "100 MiB",
  "1 GiB", "10 GiB", "Unlimited"]) {
  button("Larger limit").onClick();
  button = boot();
  assert.equal(button(label).disabled, false);
}
assert.equal(button("Larger limit").disabled, true);
button("Show image thumbnails").onClick();
assert.equal(button("Smaller limit").disabled, true);
button("Behavior").onClick();
button("Longer delay").onClick();
assert.equal(saved.hover, 300);
button = boot();
button("Behavior").onClick();
button("Shorter delay").onClick();
assert.equal(saved.hover, 200);
saved.hover = 1900;
button = boot();
button("Behavior").onClick();
button("Longer delay").onClick();
assert.equal(saved.hover, 2000);
button = boot();
button("Behavior").onClick();
assert.equal(button("Longer delay").disabled, true);
saved.hover = 2001;
saved.thumbnailLimit = -1;
button = boot();
assert.equal(button("32 MiB").disabled, true);
button("Behavior").onClick();
assert.equal(button("Shorter delay").disabled, true);
button("Advanced").onClick();
button("Configure keyboard shortcuts…").onClick();
assert.equal(edits, 1);
