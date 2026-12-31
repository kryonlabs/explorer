// Exercise the real preferences and file row handlers with an in-memory provider.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("../../../ziran/ziran/node_modules/typescript");
const tree = {
  "/": [
    { name: "z.txt", kind: "file", size: 1 },
    { name: "middle", kind: "directory" },
    { name: "a.txt", kind: "file", size: 2 }
  ],
  "/middle": [{ name: "a.txt", kind: "file", size: 3 }]
};
const opened = [];
const data = { preferences: '{"remember":false}' };
const host = {
  transform: (value, mode) =>
    mode === 4
      ? value.toLowerCase().replaceAll("ß", "ss")
      : value.normalize(mode === 0 ? "NFD" : "NFC"),
  localTime: () => ({ year: 2026, month: 12, day: 4, hour: 7, minute: 9 }),
  signal: (value) => ({ value }),
  env: (key) => (key === "ZX_NAMESPACE_ROOT" ? "/" : null),
  argv: () => [],
  focus() {},
  viewport: () => ({ width: 960, height: 640 }),
  bounds: () => ({ x: 0, y: 0, width: 100, height: 30 }),
  readData: (_, key, fallback) => data[key] ?? fallback,
  writeData: (_, key, value) => {
    data[key] = value;
  },
  parseJson: (text) => ({ ok: true, value: JSON.parse(text) }),
  desktopCapabilities: () => ({ devices: true, network: true, icons: true }),
  filesystem: ({ path, action }) =>
    action === "trashPath"
      ? { ok: true, path: "/middle" }
      : { ok: true, entries: tree[path] },
  openDirectory: (path) => ({
    path,
    entries: tree[path],
    error: "",
    watchError: ""
  }),
  tickDirectory: () => false,
  closeDirectory() {},
  desktopRequest: ({ path }) => {
    opened.push(path);
    return { ok: true };
  }
};
// Reuse compiled code across simulated restarts. Each boot still creates its
// own exports, signals, provider bindings and clock.
const factories = new Map();
function factory(name) {
  if (!factories.has(name)) {
    const path = `${__dirname}/../src/${name}.ts`;
    const source = fs.readFileSync(fs.existsSync(path) ? path : path + "x", "utf8");
    const js = ts.transpileModule(source, {
      fileName: name + ".tsx",
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.React,
        jsxFactory: "node"
      }
    }).outputText;
    factories.set(name, new Function("require", "exports", "node", "Date", js));
  }
  return factories.get(name);
}
function boot() {
  const modules = {
    "./guest-apps.c": { guestMode: () => ({ restricted: false, guestApps: false }), pollGuestApps: () => "" },
    "./startup-host.c": require("./locations-loader.js"),
    "./window-size.c": require("./band-loader.js"),
    "./columns.c": require("./columns-loader.js")(),
    "./marks.c": require("./marks-loader.js"),
    "./bulk.c": require("./bulk-loader.js")(load, tree),
    "./preferences.c": require("./preferences-loader.js")(),
    "./toolbar-editor.c": { toolbarEditing: () => host.signal(false) },
    "./actions-ui.c": { managingSignal: () => host.signal(false) },
    "./toolbar-state.c": { loadToolbar() {} },
    "./preview-pane.c": require("./controller-loader.js")("preview-pane", host, "embeddedPreview"),
    "./actions.c": { actionSignal: () => host.signal([]), loadActions() {} },
    "./sidebar-icon.c": { sidebarPicture: () => null, themePicture: () => null },
    "./artwork": {
      changeWindowIcon: host.signal(true),
      imagePreview: host.signal(false),
      sidebarImage() {},
      artwork() {},
      requestArtwork() {}
    },
    // The off-row click is clamped to the edge of the list on release.
    "./rubber-band.c": require("./band-loader.js"),
    "./list-layout.c": require("./band-loader.js"),
    "./list-input.c": require("./band-loader.js"),
    "./tab-path.c": require("./band-loader.js"),
    "./selection.c": require("./band-loader.js"),
    "./file-type.c": require("./band-loader.js"),
    "./model.c": require("./model-loader.js")(host),
    "./network-entry.c": require("./band-loader.js"),
    "./detail-header.c": {},
    "./completion.c": require("./band-loader.js"),
    "./column-model.c": require("./band-loader.js"),
    "./file-row.c": { fileRow: (_, width, props) => ({ props }) },
    "./file-view.c": {
      file_art: () => null,
      file_label: () => null,
      file_band_hit: (_, index, x, y) => x >= 0 && x < 100 && y >= 0 && y < 30,
      file_hit: (_, index, x, y) => x >= 0 && x < 100 && y >= 0 && y < 30
    },
    "./shortcut-editor.c": { editingSignal: () => host.signal(false) },
    "./server-preview.c": { previewSignal: () => host.signal({ uri: "" }) },
    "./extensions.c": {}
  };
  // Running a ZX fixture in a subprocess must not count as time between clicks.
  let clickTime = 0;
  function load(name) {
    if (name === "./expanded.c") return modules[name] ||= require("./controller-loader.js")("expanded", host, null, load);
    if (name === "./interaction.c") return modules[name] ||= require("./interaction-loader.js")();
    const initializer = { "./artwork.c": "initializeArtwork", "./folder-counts.c": "initializeFolderCounts", "./marks-controller.c": "initializeMarks" }[name];
    if (initializer)
      return modules[name] ||= require("./controller-loader.js")(name.slice(2, -2), host, initializer, load);
    const init = { "./column-state.c": "columnState", "./preferences-state.c": "preferenceState", "./geometry.c": "geometryState", "./session.c": "reopenSignal" }[name];
    if (init && !modules[name]) {
      modules[name] = require("./controller-loader.js")(name.slice(2, -2), host, init, load);
      modules[name][init]();
    }
    if (name === "./rename.c" || name === "./rename-plan.c")
      return require("./rename-loader.js");
    if (["./bindings.c", "./shortcuts.c", "./menu-navigation.c"].includes(name))
      return require("./shortcut-loader.js");
    if (name === "./shortcut-state.c" || name === "./binding-state.c")
      return modules[name] ||= require("./shortcut-state-loader.js")(name, host, load);
    if (name === "./resident.c") return modules[name] ||= require("./controller-loader.js")("resident", host, null, load);
    if (name === "./store-core.c") return modules[name] ||= require("./store-loader.js")(host, load);
    if (name === "./copy-policy.c") return modules[name] ||= require("./controller-loader.js")("copy-policy");
    if (name.endsWith(".css")) return {};
    if (name.startsWith("ziran")) return host;
    if (modules[name]) return modules[name];
    if (name === "./locations.c") return require("./locations-loader.js");
    if (name === "./network-core.c") return modules[name] ||= require("./network-loader.js").initialized(host, load);
    if (name === "./network-rules.c") return require("./network-rules-loader.js");
    if (name === "./devices.c") return modules[name] = require("./devices-loader.js")(load, host);
    if (name === "./windows.c") return modules[name] = require("./windows-loader.js")(load, host);
    if (name === "./navigation.c") return modules[name] = require("./navigation-loader.js")(load, host);
    if (name === "./drag.c") return modules[name] = require("./drag-loader.js").controller(load, host);
    if (name === "./tree.c") return modules[name] = require("./tree-loader.js")(load, tree);
    if (name === "./location.c") return modules[name] = require("./location-loader.js")(load, tree);
    const exports = (modules[name] = {});
    factory(name)(
      load,
      exports,
      (type, props, ...children) => ({ type, props, children: children.flat() }),
      name === "./click" ? { now: () => (clickTime += 100) } : Date
    );
    return exports;
  }
  const store = load("./store");
  const prefs = load("./preferences");
  const list = require("./file-list-loader.js").preferences(load, host.bounds());
  prefs.loadPreferences();
  store.reload();
  function button(label) {
    // Inspect the bound controls without putting a modal over file-row tests.
    const body = () => modules["./preferences.c"].Preferences().children[0].children;
    const nav = body().find((item) => item.props?.className === "explorer-pref-tabs");
    for (const category of nav.children) {
      category.props.onClick();
      const pages = body().filter(
        (item) => item.props?.className === "explorer-pref-page" && item.props.when
      );
      assert.equal(pages.length, 1);
      assert.equal(pages[0].props["aria-label"], category.children[0]);
      const target = pages[0].children.find(
        (item) => item.type === "button" && item.children.includes(label)
      );
      if (target) return target.props;
    }
    assert.fail(`Missing preference ${label}`);
  }
  const click = list.click;
  return {
    store,
    load,
    prefs,
    list,
    columns: { ...load("./columns.c"), ...load("./column-state.c") },
    model: load("./model"),
    session: load("./session"),
    nav: load("./navigation"),
    button,
    click
  };
}
const grouping = "Sort folders before files";
const activation = "Open items with a single click";
const names = (tab) => tab.entries.map((e) => e.name);
const { store, nav, button, click } = boot();
assert.equal(button(activation)["aria-pressed"], false);
assert.equal(button(grouping)["aria-pressed"], true);
assert.deepEqual(names(store.currentTab()), ["middle", "a.txt", "z.txt"]);
click(1);
assert.deepEqual(opened, []);
click(1);
assert.deepEqual(opened, ["/a.txt"]);
nav.toggleSplit();
store.runSearch("*");
store.tickFilesystem(1);
store.tickFilesystem(2);
assert.deepEqual(names(store.currentTab()), ["middle", "a.txt", "a.txt", "z.txt"]);
store.clickRow(2, false, false);
button(grouping).onClick();
assert.deepEqual(names(nav.paneTab(1)), ["a.txt", "middle", "z.txt"]);
assert.deepEqual(names(store.currentTab()), ["a.txt", "a.txt", "middle", "z.txt"]);
assert.equal(store.selectedEntry().path, "/middle/a.txt");
assert.equal(store.currentTab().focus, 1);
assert.equal(store.currentTab().anchor, 1);
store.setSortMode("name");
assert.deepEqual(names(store.currentTab()), ["z.txt", "middle", "a.txt", "a.txt"]);
button(activation).onClick();
const fresh = boot();
assert.equal(fresh.button(activation)["aria-pressed"], true);
assert.deepEqual(names(fresh.store.currentTab()), ["a.txt", "middle", "z.txt"]);
fresh.click(0, { ctrlKey: true });
fresh.click(2, { shiftKey: true });
assert.deepEqual(fresh.store.currentTab().selected, [true, true, true]);
fresh.click(0, { cancel: true });
fresh.click(0, { clientX: 110 });
assert.deepEqual(opened, ["/a.txt"]);
fresh.click(2);
fresh.click(2);
assert.deepEqual(opened, ["/a.txt", "/z.txt"]);
fresh.click(1);
assert.equal(fresh.store.currentTab().cwd, "/middle");
fresh.store.navigateTracked("/");
fresh.click(1, { button: 1 });
assert.equal(fresh.store.tabs.value.length, 2);
assert.equal(fresh.store.currentTab().cwd, "/middle");
fresh.store.closeTab();
fresh.store.runSearch("*");
fresh.store.tickFilesystem(1);
fresh.store.tickFilesystem(2);
assert.deepEqual(names(fresh.store.currentTab()), [
  "a.txt",
  "a.txt",
  "middle",
  "z.txt"
]);
const option = "Reopen folder tabs and split panes";
const window1 = boot();
assert.equal(window1.button(option)["aria-pressed"], false);
window1.button(option).onClick();
window1.store.newTab("/middle");
window1.nav.toggleSplit();
window1.nav.activatePane(1);
window1.store.newTab("/");
window1.nav.splitRatio.value = 63;
window1.session.saveSession(600);
const window2 = boot();
assert.equal(window2.session.restoreSession(), true);
assert.equal(window2.nav.activePane.value, 1);
assert.equal(window2.nav.splitRatio.value, 63);
assert.equal(window2.nav.paneTab(0).cwd, "/middle");
assert.equal(window2.nav.paneTab(1).cwd, "/");
assert.equal(window2.nav.paneTabs(1).length, 2);
data.session = JSON.stringify({ ...JSON.parse(data.session), root: "/other" });
assert.equal(boot().session.restoreSession(), false);
window2.button(option).onClick();
assert.equal(data.session, "{}");
const places = boot();
places.button(option).onClick();
places.store.newTab(places.store.COMPUTER);
places.store.newTab(places.store.NETWORK);
places.store.newTab(places.store.resolveTrash());
places.session.saveSession(600);
assert.deepEqual(JSON.parse(data.session).panes[0].paths, [
  "/",
  "computer:///",
  "network:///",
  "trash:///"
]);
const restored = boot();
assert.equal(restored.session.restoreSession(), true);
assert.equal(restored.store.isTrash(), true);
assert.equal(restored.store.tabs.value.length, 4);
restored.button(option).onClick();
for (const label of [
  "Always show the tab bar",
  "Open new windows in split view",
  "Include contents by default when changing folder permissions",
  "Verify local copies before saving"
]) {
  assert.equal(restored.button(label)["aria-pressed"], false);
  restored.button(label).onClick();
  assert.equal(boot().button(label)["aria-pressed"], true);
}
const display = boot();
const photo = { name: "photo.png", kind: "file", size: 1048576 };
assert.equal(display.model.showThumbnail(photo), true);
display.button("Maximum thumbnail file size · ").onClick();
const limited = boot().model;
assert.equal(limited.thumbnailLimit.value, 1);
assert.equal(limited.showThumbnail(photo), true);
assert.equal(limited.showThumbnail({ ...photo, size: 1048577 }), false);
assert.equal(limited.showThumbnail({ ...photo, kind: "dir" }), false);
const sample = [{ name: "a" }, { name: "Z" }];
assert.equal(display.model.formatSize(1024), "1.0 kB");
assert.equal(display.model.sortedEntries(sample, "name", false)[0].name, "a");
for (const label of [
  "Sort names case-sensitively",
  "Show sizes in binary units (KiB, MiB)",
  "Show file highlighting",
  "Show image thumbnails",
  "Show emblems",
  "Show emblems in Places and bookmarks",
  "Use the folder icon for the window",
  "YYYY-MM-DD"
])
  display.button(label).onClick();
const saved = boot().model;
assert.equal(saved.formatSize(1024), "1.0 KiB");
assert.equal(saved.formatSize(1023), "1023 bytes");
assert.equal(saved.sortedEntries(sample, "name", false)[0].name, "Z");
assert.equal(saved.modifiedLabel(1), "04/12/2026 07:09");
assert.equal(
  saved.showHighlights.value || saved.showEmblems.value || saved.thumbnails.value,
  false
);

// Repeated names and hard links in separate branches must remain distinct.
{
  const s = boot().store;
  s.setViewMode("list");
  tree["/"][2].id = tree["/middle"][0].id = "shared";
  tree["/middle"].push({ name: "inner", kind: "directory" });
  tree["/middle/inner"] = [];
  host.refreshDirectory = () => {};
  host.closeDirectory = (dir) => {
    dir.closed = true;
  };
  s.reload();
  const index = (name) => s.currentTab().entries.findIndex((e) => e.name === name);
  s.toggleExpanded(index("middle"));
  s.toggleExpanded(index("inner"));
  const nested = s.currentTab().branches[1].directory;
  s.clickRow(
    s.currentTab().entries.findIndex((e) => e.path === "/middle/a.txt"),
    false,
    false
  );
  s.setSortMode("name", true);
  const tab = s.currentTab();
  assert.deepEqual(
    tab.entries.filter((_, i) => tab.selected[i]).map((e) => e.path),
    ["/middle/a.txt"]
  );
  s.toggleExpanded(index("middle"));
  assert.equal(nested.closed, true);
  assert.equal(s.currentTab().branches.length, 0);
  assert.equal(s.currentTab().entries.length, 3);
  s.toggleExpanded(index("middle"));
  s.setViewMode("icons");
  assert.equal(s.currentTab().entries.length, 3);
}
{
  const app = boot();
  const s = app.store;
  s.setViewMode("list");
  s.toggleExpanded(s.currentTab().entries.findIndex((e) => e.name === "middle"));
  assert.equal(s.currentTab().branches.length, 1);
  app.button("Expandable folders in Details view").onClick();
  assert.equal(s.currentTab().branches.length, 0);
  assert.equal(s.currentTab().entries.length, 3);
  app.button("Show text beside icons").onClick();
  if (!app.prefs.singleClick.value) app.button(activation).onClick();
  app.button("Off").onClick();
  const next = boot();
  assert.equal(next.prefs.beside.value, true);
  assert.equal(next.prefs.hoverDelay.value, 250);
  assert.equal(next.store.expandable.value, false);
  for (const view of ["list", "icons", "compact"]) {
    s.setViewMode(view);
    s.changeZoom(0);
    const initial = s.iconSize(s.currentTab());
    assert.equal(initial, { icons: 64, list: 24, compact: 16 }[view]);
    s.changeZoom(1);
    assert(s.iconSize(s.currentTab()) > initial);
    s.changeZoom(0);
    assert.equal(s.iconSize(s.currentTab()), initial);
  }
  app.list.hover(2, 0);
  assert.equal(s.currentTab().selected[2], false);
  app.list.hover(2, 300);
  assert.equal(s.currentTab().selected[2], true);
}
const columns = boot().columns;
const divider = columns.Divider({ pane: 0, id: 0, rightId: 1, percent: 42, inset: 20 }).props;
const widths = (view) => view.visibleColumns(0, 0).map((item) => item.width);
divider.onPointerDown({ button: 0, clientX: 10 });
divider.onPointerMove({ clientX: 60 });
assert.deepEqual(widths(columns), [52, 6, 18, 24]);
divider.onPointerCancel();
assert.deepEqual(widths(columns), [42, 16, 18, 24]);
divider.onPointerDown({ button: 0, clientX: 10 });
divider.onPointerUp({ clientX: 2 });
assert.deepEqual(widths(boot().columns), [32, 26, 18, 24]);
const files = [
  {
    name: "a.zip",
    kind: "file",
    mode: 420,
    uid: 12,
    gid: 9,
    links: 3,
    path: "/z/a.zip",
    original: "/z/item"
  },
  {
    name: "z.dat",
    kind: "file",
    mode: 384,
    uid: 4,
    gid: 2,
    links: 1,
    path: "/a/z.dat",
    original: "/a/item"
  }
];
for (const mode of [
  "extension",
  "permissions",
  "owner",
  "group",
  "location",
  "links",
  "original"
]) {
  assert.equal(display.model.sortedEntries(files, mode, false)[0].name, "z.dat", mode);
  assert.equal(display.model.sortedEntries(files, mode, true)[0].name, "a.zip", mode);
}
const sizing = boot();
const fit = sizing.columns
  .ColumnEditor({ pane: 0 })
  .children.find((child) => child?.type === "button");
fit.props.onClick();
assert.equal(boot().columns.columnState().value, true);
const tab = { ...sizing.store.currentTab(), viewMode: "list" };
assert(sizing.columns.fitColumns(0, tab, 0, 1, 16));
const automatic = sizing.columns.visibleColumns(0, 800);
assert(automatic[0].width > 50);
assert(Math.abs(automatic.reduce((sum, item) => sum + item.width, 0) - 100) < 0.001);
assert(!sizing.columns.fitColumns(0, tab, 0, 1, 16));
fit.props.onClick();
assert.deepEqual(widths(boot().columns), [32, 26, 18, 24]);
// Mounted click preferences run against the compiled view in remote-click-native.sh.
const browse = boot();
const picker = browse.load("./bulk.c");
let selected = [];
picker.chooseFiles(["/z.txt"]);
function pickerButton(label) {
  const dialog = picker.BulkPicker({
    add: (items) => {
      selected = items;
    }
  });
  function find(node) {
    if (!node?.children || node.props?.when === false) return;
    if (
      node.type === "button" &&
      (node.props["aria-label"] === label || node.children.includes(label))
    )
      return node.props;
    for (const child of node.children) {
      const result = find(child);
      if (result) return result;
    }
  }
  return find(dialog);
}
assert.equal(pickerButton("Select z.txt").disabled, true);
pickerButton("Select a.txt").onClick();
pickerButton("Open").onClick();
pickerButton("Select a.txt").onClick();
pickerButton("Add selected (2)").onClick();
assert.deepEqual(
  selected.map((entry) => entry.path),
  ["/a.txt", "/middle/a.txt"]
);
assert.equal(picker.pickingFiles(), false);

// Stored dimensions use the same inclusive GDK limits as live resizes.
{
  const { restoreSize, resizeWindow } = require("./band-loader.js");
  for (const width of [319, 320.5, 16385, "640", null])
    assert.equal(restoreSize({ width, height: 481 }, false).width, 640);
  for (const height of [239, 240.1, 16385, "480", null])
    assert.equal(restoreSize({ width: 641, height }, false).height, 480);
  const normal = restoreSize({ width: 320, height: 16384 }, false);
  assert.deepEqual(normal, { width: 320, height: 16384, maximized: false, remember: true });
  const size = { width: 1920, height: 1080 };
  const pending = resizeWindow({ normal, current: normal }, size, 20, false);
  assert.equal(pending.save, undefined);
  const maximized = resizeWindow(pending, { ...size, maximized: true }, 50, true);
  assert.deepEqual(maximized.current, { ...normal, maximized: true });
  assert.equal(maximized.save, true);
}
// Debounce intermediate sizes and discard stored geometry when disabled.
{
  const app = boot();
  const geometry = app.load("./geometry");
  host.viewport = () => ({ width: 840, height: 600 });
  geometry.trackSize(100);
  geometry.trackSize(250);
  assert.equal(data["window-size"], undefined);
  geometry.trackSize(500);
  assert.equal(boot().load("./geometry").initialWindow.width, 840);
  host.argv = () => ["explorer", "--", "-B"];
  assert.equal(boot().load("./geometry").initialWindow.width, 840);
  host.argv = () => ["explorer", "a", "-B", "b"];
  const renamer = boot().load("./geometry");
  assert.equal(renamer.initialWindow.width, 960);
  host.viewport = () => ({ width: 900, height: 570 });
  renamer.trackSize(800, true);
  host.viewport = () => ({ width: 1400, height: 980, maximized: true });
  renamer.trackSize(900, true);
  host.argv = () => ["explorer", "--bulk-rename"];
  const large = boot().load("./geometry").initialWindow;
  assert.equal(large.maximized, true);
  assert.equal(large.width, 900);
  host.argv = () => [];
  assert.equal(boot().load("./geometry").initialWindow.width, 840);
  app.button("Remember window size").onClick();
  host.argv = () => ["explorer", "-B"];
  assert.equal(boot().load("./geometry").rememberSize.value, false);
  host.argv = () => [];
  host.viewport = () => ({ width: 840, height: 600 });
  const disabled = boot().load("./geometry");
  assert.equal(disabled.rememberSize.value, false);
  assert.equal(disabled.initialWindow.width, 640);
  data["window-size"] = '{"width":-1,"height":500}';
  assert.equal(boot().load("./geometry").initialWindow.height, 480);
}
const layout = boot();
for (const label of [
  "Stack split panes vertically",
  "Switch to newly opened folder tabs",
  "Show full paths in folder tabs",
  "Close tabs with middle-click",
  "Zoom with Ctrl and the scroll wheel",
  "Navigate with horizontal scrolling"
])
  layout.button(label).onClick();
layout.nav.splitRatio.value = 62;
layout.prefs.saveSplitRatio();
const restoredLayout = boot();
assert.equal(restoredLayout.nav.splitRatio.value, 62);
assert.equal(restoredLayout.prefs.stackPanes.value, true);
assert.equal(restoredLayout.prefs.fullTabPaths.value, true);
assert.equal(restoredLayout.prefs.middleClose.value, false);
assert.equal(restoredLayout.prefs.wheelZoomEnabled.value, false);
assert.equal(restoredLayout.prefs.wheelHistory.value, true);
restoredLayout.nav.middleOpen("/middle");
assert.equal(restoredLayout.store.currentTab().cwd, "/");
assert.equal(restoredLayout.store.tabs.value[1].cwd, "/middle");
restoredLayout.store.newTab("/middle");
assert.equal(restoredLayout.store.active.value, 2);
restoredLayout.button("Confirm before closing a window with multiple tabs").onClick();
restoredLayout.button("Undo history · ").onClick();
const closing = boot();
assert.equal(closing.store.undoLimit.value, 128);
closing.store.setUndoLimit(-1);
assert.equal(closing.store.undoLimit.value, 128);
closing.button("Undo history · ").onClick();
assert.equal(boot().store.undoLimit.value, 16);
const windows = closing.load("./windows.c");
assert.equal(windows.mayCloseWindow(), true);
closing.nav.toggleSplit();
assert.equal(windows.mayCloseWindow(), false);
assert.equal(closing.store.dialog.value.kind, "closeWindow");
closing.store.closeDialog();
closing.store.openPrompt("folder", "draft");
assert.equal(windows.mayCloseWindow(), false);
assert.equal(closing.store.dialog.value.kind, "folder");
closing.store.closeDialog();
let closed = 0;
host.close = () => closed++;
windows.closeWindows(false);
assert.equal(closed, 0);
windows.confirmWindowClose();
assert.equal(closed, 1);

const visual = boot();
visual.button("Templates per page · ").onClick();
visual.button("Compact labels · ").onClick();
assert.equal(visual.button("Fetch thumbnails from mounted servers")["aria-pressed"], false);
visual.button("Fetch thumbnails from mounted servers").onClick();
visual.button("Draw frames around thumbnails").onClick();
visual.button("Use small toolbar icons").onClick();
visual.button("Use symbolic icons in the sidebar").onClick();
visual.button("Show Delete permanently in file menus").onClick();
visual.button("Show folder item counts in Details").onClick();
assert.equal(visual.button("Count folder items on mounted servers")["aria-pressed"],false);
visual.button("Count folder items on mounted servers").onClick();
visual.button("Show folder tree lines").onClick();
assert.equal(visual.button("Show emblems in the folder tree")["aria-pressed"], true);
visual.button("Show emblems in the folder tree").onClick();
assert.equal(visual.prefs.placeSize.value, 24);
assert.equal(visual.prefs.treeSize.value, 16);
visual.button("Places icons · ").onClick();
visual.button("Folder tree icons · ").onClick();
const reopened = boot();
assert.equal(reopened.button("Fetch thumbnails from mounted servers")["aria-pressed"], true);
assert.equal(
  reopened.button("Show emblems in Places and bookmarks")["aria-pressed"],
  false
);
assert.equal(
  reopened.button("Use the folder icon for the window")["aria-pressed"],
  false
);
assert.equal(reopened.store.templatePageSize.value, 100);
assert.equal(reopened.prefs.smallToolbar.value, true);
assert.equal(reopened.prefs.symbolicSidebar.value, true);
assert.equal(reopened.prefs.symbolicToolbar.value, false);
const iconHost = host.desktopCapabilities;
host.desktopCapabilities = () => ({ ...iconHost(), icons: false });
const noTheme = boot();
assert.equal(noTheme.prefs.symbolicSidebar.value, false);
assert.equal(noTheme.button("Use symbolic icons in the sidebar").disabled, true);
host.desktopCapabilities = iconHost;
assert.equal(reopened.prefs.showDelete.value, false);
assert.equal(reopened.prefs.folderCounts.value, true);
assert.equal(reopened.prefs.serverFolderCounts.value, true);
assert.equal(reopened.prefs.treeLines.value, true);
assert.equal(reopened.prefs.treeEmblems.value, false);
assert.equal(reopened.prefs.placeSize.value, 32);
assert.equal(reopened.prefs.treeSize.value, 20);
const largeSizes = [64, 96, 128, 160, 192, 256, 512, 1024];
for (const size of [40, 48, ...largeSizes, 16]) {
  reopened.button("Places icons · ").onClick();
  assert.equal(reopened.prefs.placeSize.value, size);
  assert.equal(reopened.prefs.treeSize.value, 20);
}
for (const size of [24, 32, 40, 48, ...largeSizes]) {
  reopened.button("Folder tree icons · ").onClick();
  assert.equal(reopened.prefs.treeSize.value, size);
  assert.equal(reopened.prefs.placeSize.value, 16);
}
assert.equal(boot().prefs.treeSize.value, 1024);
reopened.button("Folder tree icons · ").onClick();
assert.equal(reopened.prefs.treeSize.value, 16);
assert.equal(reopened.prefs.frameThumbnails.value, true);
assert.equal(
  reopened.list.compactName("x".repeat(31) + "🌿abc"),
  "x".repeat(31) + "🌿…"
);

const zoomed = boot();
for (const [mode, step] of [
  ["icons", 2],
  ["list", -1],
  ["compact", 1]
]) {
  zoomed.store.setViewMode(mode);
  zoomed.store.changeZoom(0);
  zoomed.store.changeZoom(step);
  zoomed.prefs.tickPreferences();
}
const zoomBoot = boot();
for (const [mode, expected] of [
  ["list", 0],
  ["compact", 1],
  ["icons", 6]
]) {
  zoomBoot.store.setViewMode(mode);
  assert.equal(zoomBoot.store.currentTab().zoom, expected);
}

for (const mode of ["list", "compact", "icons"]) {
  zoomBoot.store.setViewMode(mode);
  zoomBoot.store.changeZoom(100);
  assert.equal(zoomBoot.store.iconSize(zoomBoot.store.currentTab()), 1024);
  zoomBoot.store.changeZoom(-100);
  assert.equal(zoomBoot.store.iconSize(zoomBoot.store.currentTab()), 16);
}
const counts = reopened.load("./folder-counts");
const folder = { kind: "dir", name: "count", revision: "a" };
const listing = {
  cwd: "/",
  entries: [folder, { ...folder, name: "link", link: true }]
};
const calls = [];
host.filesystem = (request) => {
  calls.push(request);
  if (request.action === "list") return { ok: true, entries: Array(128), cursor: 44 };
  return { ok: true, entries: [{ name: ".hidden" }] };
};
assert.equal(counts.tickCounts(0, listing, 0, 2), false);
assert.equal(counts.folderLabel(0, "/count", "a"), "");
assert.equal(counts.tickCounts(0, listing, 0, 2), true);
assert.equal(counts.folderLabel(0, "/count", "a"), "129 items");
assert.equal(counts.tickCounts(0, listing, 0, 2), false);
assert.equal(calls.length, 2);
folder.revision = "b";
counts.tickCounts(0, listing, 0, 2);
counts.tickCounts(0, listing, 1, 2);
assert.deepEqual(calls.at(-1), { action: "close", handle: 44 });
assert.equal(counts.folderLabel(0, "/count", "a"), "");
counts.tickCounts(1, listing, 0, 2);
counts.clearCounts(1);
assert.deepEqual(calls.at(-1), { action: "close", handle: 44 });

const dates = boot();
while (dates.model.dateFormat.value < 3) {
  dates
    .button(["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY"][dates.model.dateFormat.value])
    .onClick();
}
dates.prefs.preferencesOpen.value = true;
const displayPage = dates.prefs
  .Preferences()
  .children[0].children.find(
    (item) => item.props?.["aria-label"] === "Display" && item.props.when
  );
const field = displayPage.children.find((item) => item.type === "input");
assert.ok(field.props.when);
field.props.onInput("%a %F %T");
const restoredDate = boot().model;
assert.equal(restoredDate.dateFormat.value, 3);
assert.equal(restoredDate.customDate.value, "%a %F %T");

data.preferences = JSON.stringify({ intermediateMode: -1 });
const staged = boot();
assert.equal(staged.load("./copy-policy").intermediateMode.value, 0);
staged.button("Always").onClick();
const servers = boot();
assert.equal(servers.load("./copy-policy").directCopy(true), false);
assert.equal(servers.load("./copy-policy").directCopy(false), true);
servers.button("Server transfers only").onClick();
const direct = boot();
assert.equal(direct.load("./copy-policy").directCopy(true), true);
direct.button("Never for new files").onClick();
assert.equal(JSON.parse(data.preferences).intermediateMode, 0);

data.preferences = JSON.stringify({ concurrentCopies: true });
const legacyCopies = boot();
assert.equal(legacyCopies.load("./copy-policy").copyMode.value, 1);
legacyCopies.button("Independent copies").onClick();
legacyCopies.button("Local files only").onClick();
assert.equal(JSON.parse(data.preferences).copyMode, 3);
const savedCopies = boot();
assert.equal(savedCopies.load("./copy-policy").copyMode.value, 3);
savedCopies.button("Same local filesystem").onClick();
savedCopies.button("Idle local filesystems").onClick();
assert.equal(JSON.parse(data.preferences).copyMode, 0);

data.preferences = JSON.stringify({ date: 4 });
const calendar = boot();
const originalClock = Date.now;
const previousLocalTime = host.localTime;
Date.now = () => Date.UTC(2024, 2, 1, 0, 1);
host.localTime = seconds => {
  const date = new Date(seconds * 1000);
  return {year: date.getUTCFullYear(),month: date.getUTCMonth()+1,day: date.getUTCDate()};
};
host.zoneDate = format => format === "%A" ? "Wednesday" : format === "%H:%M" ? "23:59" : format;
const labelAt = (day) => calendar.model.modifiedLabel(Date.UTC(2024,1,day,23,59)/1000);
assert.equal(labelAt(30), "Today");
assert.equal(labelAt(29), "Yesterday");
assert.equal(labelAt(28), "Wednesday");
assert.equal(labelAt(23), "%x");
calendar.button("Simple").onClick();
assert.equal(labelAt(29), "Yesterday at 23:59");
calendar.button("Short").onClick();
assert.match(labelAt(20), /%B/);
calendar.button("Long").onClick();
assert.equal(labelAt(20), "%FT%T%z");
calendar.button("ISO 8601").onClick();
assert.equal(labelAt(29), "Yesterday at 23:59");
assert.equal(labelAt(20), calendar.model.customDate.value);
Date.now = originalClock;
host.localTime = previousLocalTime;
calendar.button("Include File Manager in the window title").onClick();
calendar.button("Show full local path in the window title").onClick();
const titlePrefs = boot();
assert.equal(titlePrefs.model.dateFormat.value, 8);
assert.equal(titlePrefs.load("./windows.c").explorerTitle(), "/");
titlePrefs.button("Include File Manager in the window title").onClick();
assert.equal(titlePrefs.load("./windows.c").explorerTitle(), "/ — File Manager");

data.preferences = JSON.stringify({ recursive: false });
const searchDefaults = boot();
assert.equal(searchDefaults.store.includeServerSubfolders.value, false);
searchDefaults.button("Search local subfolders").onClick();
const localSearch = boot();
assert.equal(localSearch.store.searchSubfolders(), true);
assert.equal(localSearch.store.includeServerSubfolders.value, false);
localSearch.load("./devices").devices.value = [{ path: "/middle", uri: "dav://server/" }];
localSearch.store.navigateTracked("/middle");
assert.equal(localSearch.store.searchSubfolders(), false);
localSearch.store.toggleSearchSubfolders();
localSearch.prefs.tickPreferences();
assert.equal(boot().store.includeServerSubfolders.value, true);

for (const label of ["Show file highlighting", "Expandable folders in Details view"]) {
  const option = boot().button(label);
  option.onClick();
  assert.equal(boot().button(label)["aria-pressed"], !option["aria-pressed"]);
}

// A drop adds unique paths to the batch, never to the obscured folder.
const dropped = boot();
const batch = dropped.load("./bulk.c");
const drag = dropped.load("./drag.c");
const savedFs = host.filesystem;
let inspected = [];
host.fileCapabilities = () => ({ drag: true });
host.readDrop = () => ({ ok: true, x: 4, y: 5, action: "cut", paths: ["/middle/a.txt", "/middle/a.txt"] });
host.filesystem = ({ action, path }) => {
  assert.equal(action, "stat");
  inspected.push(path);
  return { ok: true, entry: tree["/middle"][0] };
};
batch.openBulkRenamer([{ name: "z.txt", path: "/z.txt", kind: "file" }]);
assert.equal(drag.tickDrops(), true);
assert.deepEqual(inspected, ["/middle/a.txt"]);
const preview = () => JSON.stringify(batch.BulkRenamer());
assert.match(preview(), /a-2.txt/);
drag.tickDrops();
assert.match(preview(), /already in the batch/);
host.readDrop = () => ({ ok: true, paths: ["/z2.txt", "dav://server/remote"] });
drag.tickDrops();
assert.match(preview(), /Choose local files/);
assert.doesNotMatch(preview(), /z2.txt/);
function batchButton(label) {
  const header = batch.BulkRenamer().children[0].children.find(
    (node) => node.props?.className === "explorer-batch-row"
  );
  header.children.find((button) => button.children.includes(label)).props.onClick();
}
batchButton("A–Z");
assert.match(preview(), /a-1.txt/);
assert.match(preview(), /z-2.txt/);
batchButton("Z–A");
assert.match(preview(), /a-2.txt/);
batchButton("Clear list");
assert.match(preview(), /0 of 0 will change/);
batch.BulkRenamer().props.onCancel();
dropped.store.openDialog(dropped.store.makeDialog("rename"));
assert.equal(drag.tickDrops(), false);
assert.deepEqual(inspected, ["/middle/a.txt", "/z2.txt"]);
host.filesystem = savedFs;

const renameDialog = boot();
const renameTools = renameDialog.load("./bulk.c");
const exampleFile = [{ name: "a.txt", path: "/a.txt", kind: "file" }];
const bodyOfRename = () => renameTools.BulkRenamer().children[0].children;
function switchTool(label) {
  bodyOfRename()[1].children.find((b) => b.children.includes(label)).props.onClick();
}
data["last-renamer"] = "unknown";
renameTools.openBulkRenamer(exampleFile);
assert.match(JSON.stringify(bodyOfRename()), /a-1.txt/);
switchTool("Replace");
bodyOfRename()[3].children[1].props.onInput("draft-name");
switchTool("Number");
bodyOfRename()[3].children[1].props.onInput("19");
switchTool("Replace");
assert.equal(bodyOfRename()[3].children[1].props.value, "draft-name");
switchTool("Number");
assert.match(JSON.stringify(bodyOfRename()), /a-19.txt/);
renameTools.BulkRenamer().props.onCancel();
assert.equal(data["last-renamer"], "unknown");
data["last-renamer"] = "Replace";
renameTools.openBulkRenamer(exampleFile);
assert.equal(bodyOfRename()[3].children[1].props.value, "");
assert.match(JSON.stringify(bodyOfRename()), /Find text/);
renameTools.BulkRenamer().props.onCancel();
delete data["last-renamer"];

const pickerApp = boot();
const batchPicker = pickerApp.load("./bulk.c");
tree["/"] = Array.from({ length: 10 }, (_, i) => ({ name: `pic${i}.jpg`, kind: "file" }));
tree["/"].push({ name: "notes.txt", kind: "file" });
batchPicker.chooseFiles(["/pic1.jpg"]);
let added;
const pickerView = () => batchPicker.BulkPicker({ add: (items) => { added = items; } });
const patternControls = () => pickerView().children[0].children[2].children;
patternControls()[0].props.onInput("*.jpg");
patternControls()[1].props.onClick();
patternControls()[1].props.onClick();
assert.match(JSON.stringify(pickerView()), /Add selected \(9\)/);
patternControls()[2].props.onClick();
assert.match(JSON.stringify(pickerView()), /Add selected \(0\)/);
patternControls()[0].props.onInput("pic[1-3].jpg");
patternControls()[0].props.onKeyDown({ key: "Enter" });
pickerView().children[1].children[1].props.onClick();
assert.deepEqual(added.map((e) => e.path), ["/pic2.jpg", "/pic3.jpg"]);

const addressApp = boot();
const address = addressApp.load("./location.c");
addressApp.store.editingLocation.value = true;
tree["/"] = [{ name: "space #100%", kind: "directory" }, { name: "aá", kind: "file" }, { name: "aé", kind: "file" }];
address.updateLocation("file://localhost/space%20");
address.tickLocation(1);
assert.deepEqual(address.suggestions.value, ["file://localhost/space%20%23100%25/"]);
address.updateLocation("file:///a");
address.locationKey({ key: "Tab" });
assert.equal(addressApp.store.locationText.value, "file:///a");
assert.equal(address.highlighted.value, 0);
address.locationKey({ key: "Tab", shiftKey: true });
assert.equal(address.highlighted.value, 1);
address.locationKey({ key: "ArrowDown" });
assert.equal(address.highlighted.value, 0);
address.updateLocation("file://other/space");
assert.deepEqual(address.suggestions.value, []);
assert.equal(address.locationKey({ key: "Tab" }), false);
address.updateLocation("file:///space%2F");
assert.deepEqual(address.suggestions.value, []);

const mountedAddress = boot();
const serverInput = mountedAddress.load("./location.c");
const mountedStore = mountedAddress.store;
const baseAddress = "dav://example.test/share/";
const projectAddress = baseAddress + "Project%20notes/";
const snapshot = [
  { name: "Project notes", uri: projectAddress, browse: true },
  { name: ".private", uri: baseAddress + ".private/", browse: true }
];
mountedStore.visitMounted(baseAddress, "Share");
mountedAddress.load("./network-core.c").networkListing = (uri) =>
  uri === baseAddress ? { locations: snapshot, message: "" } : undefined;
mountedStore.editingLocation.value = true;
serverInput.updateLocation(baseAddress);
assert.deepEqual(serverInput.suggestions.value, [projectAddress]);
serverInput.updateLocation(".pr");
assert.deepEqual(serverInput.suggestions.value, [baseAddress + ".private/"]);
serverInput.updateLocation("Project n");
assert.equal(serverInput.locationKey({ key: "Tab" }), true);
assert.equal(mountedStore.locationText.value, projectAddress);
serverInput.locationKey({ key: "Enter" });
assert.equal(mountedStore.currentTab().cwd, projectAddress);
assert.equal(mountedStore.mountedParents[projectAddress], baseAddress);
serverInput.acceptLocation("..");
assert.equal(mountedStore.currentTab().cwd, baseAddress);
serverInput.acceptLocation("../outside");
assert.match(mountedStore.error.value, /outside the mounted folder/);
assert.equal(mountedStore.currentTab().cwd, baseAddress);

// Directory watches supply the identity. A rename keeps the mark and a
// replacement at the same path must not inherit it, even with Places disabled.
{
  data.preferences = JSON.stringify({ treeEmblems: false, shortcutEmblems: false });
  data.marks = JSON.stringify([
    { key: '["/",""]i:dir-1', foreground: "", background: "", emblems: 5 }
  ]);
  const app = boot();
  const folders = app.load("./tree.c");
  app.nav.treeVisible.value = true;
  app.store.sidebarVisible.value = true;
  tree["/"] = [{ name: "renamed", kind: "directory", id: "dir-1" }];
  app.store.navigateTracked("/middle");
  folders.tickTree(1000);
  function branch() {
    return folders.DirectoryTree().children[1].children.find(
      (child) => child?.props?.role === "treeitem"
    );
  }
  assert.equal(branch().props["aria-label"], "renamed");
  app.button("Show emblems in the folder tree").onClick();
  assert.equal(branch().props["aria-label"], "renamed, Favorite, Loved");
  assert.equal(branch().children[1].children[0], "★♥");
  tree["/"][0].id = "dir-2";
  assert.equal(folders.tickTree(1100), true);
  assert.equal(branch().props["aria-label"], "renamed");
  app.prefs.treeEmblems.value = false;
  app.prefs.symbolicSidebar.value = true;
  assert.equal(branch().children[0].symbolic, true);
  folders.boxes["explorer-tree-/renamed"] = { x: 20, y: 40, width: 100, height: 24 };
  assert.equal(folders.treeTarget(21, 40), "/renamed");
  assert.equal(folders.treeTarget(21, 64), "");
  branch().props.onKeyDown({ key: "F10", shiftKey: true });
  assert.deepEqual(folders.effects, [["menu", 44, 64, "/renamed"]]);
  branch().props.onPointerDown({ button: 1 });
  assert.deepEqual(folders.effects, [["middle", "/renamed"]]);
  tree["/renamed"] = [{ name: "child", kind: "directory" }];
  branch().props.onKeyDown({ key: "ArrowRight" });
  assert.equal(branch().props["aria-expanded"], true);
  branch().props.onKeyDown({ key: "ArrowRight" });
  assert.deepEqual(folders.effects, [["focus", "explorer-tree-/renamed/child"]]);
  branch().props.onKeyDown({ key: "ArrowLeft" });
  assert.deepEqual(folders.effects, [["close", "/renamed"]]);
  app.nav.treeVisible.value = false;
  assert.equal(folders.tickTree(1200), true);
  assert.deepEqual(folders.effects, [["close", "/"]]);
  assert.equal(folders.treeTarget(21, 40), "");
  delete tree["/renamed"];
}

// A desktop mount may expose a namespace path instead of a GIO URI. Do not
// offer the first page as a partial batch or lose the order of the arguments.
{
  const app = boot();
  const startup = require("./startup-loader.js")(app.load, host);
  const bulk = app.load("./bulk.c");
  const folder = "dav://example.test/share/";
  host.argv = () => ["explorer", "-B", folder + "last.txt", folder + "first.txt"];
  const file = { kind: "file", size: 1, mode: 420, modified: 0, link: false, revision: "1" };
  tree["/mounted"] = [{ ...file, name: "first.txt", id: "a" }];
  app.load("./devices").enterLocation = (path, destination, request) => {
    assert.equal(path, folder);
    assert.equal(destination, "current");
    request.opened = "/mounted";
    app.store.navigateTracked(request.opened);
  };
  assert.equal(startup.startExplorer(), true);
  const directory = app.store.currentTab().directory;
  directory.loading = true;
  assert.equal(startup.tickStartup(), false);
  assert.equal(bulk.bulkSignal().value, false);
  directory.entries.push({ ...file, name: "last.txt", id: "b" });
  directory.loading = false;
  assert.equal(startup.tickStartup(), true);
  assert.equal(bulk.bulkSignal().value, true);
  assert.match(JSON.stringify(bulk.BulkRenamer()), /last-1.txt.*first-2.txt/);
}

// Existing profiles store a boolean. A temporary address edit must never
// overwrite the selected toolbar state on disk.
for (const pathbar of [false, true]) {
  data.preferences = JSON.stringify({ pathbar });
  const app = boot();
  const mode = pathbar ? "buttons" : "entry";
  assert.equal(app.store.locationBar.value, mode);
  app.store.toggleLocationBar(mode);
  app.prefs.tickPreferences();
  assert.equal(app.store.locationBar.value, "hidden");
  const reopened = boot();
  assert.equal(reopened.store.locationBar.value, "hidden");
  reopened.store.editLocation();
  reopened.prefs.tickPreferences();
  assert.equal(JSON.parse(data.preferences).locationBar, "hidden");
  reopened.store.editingLocation.value = false;
  reopened.store.toggleLocationBar(mode);
  reopened.prefs.tickPreferences();
  assert.equal(boot().store.locationBar.value, mode);
}

// A fixed startup view must not override live tabs or borrow another view's zoom.
{
  data.preferences = JSON.stringify({ remember: false, defaultView: "invalid" });
  const app = boot();
  const choose = "Default view · ";
  app.store.setViewMode("list");
  app.store.changeZoom(-2);
  app.prefs.tickPreferences();
  app.store.setViewMode("icons");
  app.store.changeZoom(1);
  app.prefs.tickPreferences();
  app.button(choose).onClick();
  app.button(choose).onClick();
  assert.equal(JSON.parse(data.preferences).defaultView, "list");
  assert.equal(app.store.currentTab().viewMode, "icons");
  const next = boot();
  const s = next.store;
  const check = (view, zoom) => {
    next.prefs.tickPreferences();
    assert.equal(s.currentTab().viewMode, view);
    assert.equal(s.currentTab().zoom, zoom);
  };
  check("list", 0);
  s.setViewMode("icons");
  check("icons", 5);
  s.newTab("/middle");
  check("icons", 5);
  s.setViewMode("compact");
  check("compact", 0);
  s.switchTab(-1);
  check("icons", 5);
  s.navigateTracked("/middle");
  check("icons", 5);
  s.switchTab(1);
  check("compact", 0);
  assert.equal(boot().store.currentTab().viewMode, "list");
  next.button(choose).onClick();
  assert.equal(boot().store.currentTab().viewMode, "compact");
  next.button(choose).onClick();
  s.switchTab(-1);
  check("icons", 5);
  assert.equal(boot().store.currentTab().viewMode, "icons");
  s.switchTab(1);
  check("compact", 0);
  assert.equal(boot().store.currentTab().viewMode, "compact");
}
{
  data.preferences = JSON.stringify({ remember: true, defaultView: "list" });
  const app = boot();
  const s = app.store;
  s.setViewMode("compact");
  app.prefs.tickPreferences();
  s.navigateTracked("/middle");
  app.prefs.tickPreferences();
  assert.equal(s.currentTab().viewMode, "list");
  s.goBack();
  app.prefs.tickPreferences();
  assert.equal(s.currentTab().viewMode, "compact");
  assert.equal(boot().store.currentTab().viewMode, "compact");
  app.prefs.clearFolderSettings();
  assert.equal(s.currentTab().viewMode, "list");
  s.setViewMode("icons");
  app.button("Use this view for new folders").onClick();
  s.navigateTracked("/middle");
  app.prefs.tickPreferences();
  assert.equal(s.currentTab().viewMode, "icons");
}
// Restoring another tab's view must keep a selected hidden file visible.
{
  data.preferences = JSON.stringify({ remember: true, defaultView: "list" });
  const app = boot();
  const s = app.store;
  for (const name of [".secret", "draft~"]) {
    const tab = {
      ...s.currentTab(),
      id: `hidden-${name}`,
      viewMode: "compact",
      showHidden: true,
      entries: [{ kind: "file", name }],
      selected: [true]
    };
    s.tabs.value = [tab];
    app.prefs.tickPreferences();
    assert.equal(s.currentTab().viewMode, "list");
    assert.equal(s.currentTab().showHidden, true);
    assert.equal(s.currentTab().entries, tab.entries);
    assert.equal(s.currentTab().selected, tab.selected);
  }
}

// Old defaults and folder-specific settings migrate independently, once.
{
  const view = { viewMode: "icons", sortMode: "name", sortReverse: false,
    showHidden: false, zoom: 17, zoomLevels: [17, 6, 6] };
  data.preferences = JSON.stringify({ remember: true, defaults: view,
    folders: [{ path: "/middle", view: { ...view, viewMode: "list", zoom: 11 } }] });
  const app = boot();
  assert.deepEqual(app.store.currentTab().zoomLevels, [11, 1, 0]);
  app.store.navigateTracked("/middle");
  app.prefs.tickPreferences();
  assert.deepEqual(app.store.currentTab().zoomLevels, [11, 3, 0]);
  app.store.changeZoom(1);
  app.prefs.tickPreferences();
  assert.equal(JSON.parse(data.preferences).zoomVersion, 2);
  const restart = boot();
  restart.store.navigateTracked("/middle");
  restart.prefs.tickPreferences();
  assert.deepEqual(restart.store.currentTab().zoomLevels, [11, 4, 0]);
}
