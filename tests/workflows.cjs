// Run the app state machine with deterministic, synchronous provider responses.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("../../../ziran/ziran/node_modules/typescript");
const file = (name, kind = "file") => ({
  name,
  kind,
  revision: "rev-" + name,
  size: 4
});
const tree = {
  "/": [file("b.txt"), file("a.png"), file("sub", "directory")],
  "/sub": [file("a.png")],
  "/Templates": [file("note.md")]
};
let submitted = [];
let request;
const host = {
  signal: (value) => ({ value }),
  transform: (value, mode) =>
    mode === 4
      ? value.toLowerCase().replaceAll("ß", "ss")
      : value.normalize(mode === 0 ? "NFD" : "NFC"),
  env: (key) => (key === "ZX_NAMESPACE_ROOT" ? "/" : null),
  argv: () => [],
  focus: () => {},
  readData: (_, key, value) => value,
  parseJson: (text) => ({ ok: true, value: JSON.parse(text) }),
  filesystem: ({ action, path }) =>
    action === "stat"
      ? { ok: path === "/taken" }
      : { ok: true, trash: true, entries: tree[path] },
  openDirectory: (path) => ({
    path,
    entries: tree[path],
    loading: false,
    error: "",
    watchError: ""
  }),
  tickDirectory: () => false,
  closeDirectory: (d) => {
    d.closed = true;
  },
  startFileJob: (tasks) => {
    submitted = tasks;
    return { status: "done", committed: 0, results: [], inverse: [] };
  },
  stepFileJob: () => {},
  chooseHandler: () => ({ ok: true, handler: { name: "Viewer", id: "viewer" } }),
  desktopRequest: (r) => {
    request = r;
    return { ok: true };
  }
};
// Compiling a native fixture can take longer than the typeahead timeout.
// Advance the input clock explicitly, independently of compiler latency.
let inputTime = 10000;
const modules = { "./guest-apps.c": { guestMode: () => ({ restricted: false, guestApps: false }), pollGuestApps: () => "" } };
function load(name) {
  if (name === "./expanded.c") return modules[name] ||= require("./controller-loader.js")("expanded", host, null, load);
  if (name === "./interaction.c") return modules[name] ||= require("./interaction-loader.js")();
  const initializer = { "./artwork.c": "initializeArtwork", "./folder-counts.c": "initializeFolderCounts", "./marks-controller.c": "initializeMarks" }[name];
  if (initializer)
    return modules[name] ||= require("./controller-loader.js")(name.slice(2, -2), host, initializer, load);
  const init = { "./preferences-state.c": "preferenceState", "./geometry.c": "geometryState", "./session.c": "reopenSignal" }[name];
  if (init && !modules[name]) {
    modules[name] = require("./controller-loader.js")(name.slice(2, -2), host, init, load);
    modules[name][init]();
  }
  if (name === "./help.c" || name === "./capabilities.c")
    return modules[name] ||= require("./controller-loader.js")(name.slice(2, -2), host, null, load);
  if (name === "./shortcut-state.c" || name === "./binding-state.c")
    return modules[name] ||= require("./shortcut-state-loader.js")(name, host, load);
  if (name === "./resident.c") return modules[name] ||= require("./controller-loader.js")("resident", host, null, load);
  if (name === "./store-core.c") return modules[name] ||= require("./store-loader.js")(host, load);
  if (name === "./copy-policy.c") return modules[name] ||= require("./controller-loader.js")("copy-policy");
  if (name === "./model.c") return modules[name] ||= require("./model-loader.js")(host);
  if (name === "./tab-path.c") return require("./band-loader.js");
  if (name === "./rename.c" || name === "./rename-plan.c")
    return require("./rename-loader.js");
  if (["./window-size.c", "./selection.c", "./list-input.c", "./network-entry.c", "./file-type.c"].includes(name)) return require("./band-loader.js");
  if (["./bindings.c", "./shortcuts.c", "./menu-navigation.c"].includes(name))
    return require("./shortcut-loader.js");
  if (name.startsWith("ziran")) return host;
  if (modules[name]) return modules[name];
  if (name === "./locations.c" || name === "./startup-host.c") return require("./locations-loader.js");
  if (name === "./network-core.c") return modules[name] ||= require("./network-loader.js").initialized(host, load);
  if (name === "./network-rules.c") return require("./network-rules-loader.js");
  if (name === "./devices.c") return modules[name] = require("./devices-loader.js")(load, host);
  if (name === "./windows.c") return modules[name] = require("./windows-loader.js")(load, host);
  if (name === "./navigation.c") return modules[name] = require("./navigation-loader.js")(load, host);
  if (name === "./server-preview.c") return modules[name] = require("./server-preview-loader.js")(load, host);
  const source = fs.readFileSync(`${__dirname}/../src/${name}.ts`, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  const exports = (modules[name] = {});
  new Function("require", "exports", "Date", js)(
    load, exports, name === "./typeahead" ? { now: () => inputTime } : Date
  );
  return exports;
}
const { menuTarget, menuAccess } = load("./menu-navigation.c");
const menu = [{ disabled: true }, {}, { kind: "separator" }, {}, { disabled: true }];
assert.equal(menuTarget("Home", menu, 3), 1);
assert.equal(menuTarget("End", menu, 1), 3);
assert.equal(menuTarget("ArrowUp", menu, 1), 3);
assert.equal(menuTarget("ArrowDown", menu, 3), 1);
assert.equal(menuTarget("ArrowDown", menu, 1), 3);
assert.equal(menuTarget("Home", [{ disabled: true }], -1), -1);
assert.equal(menuTarget("End", [], -1), -1);
assert.equal(menuTarget("ArrowUp", [{}, {}], -1), 1);
assert.equal(menuAccess("a", [{ kind: "separator", accessKey: "A" }]), -1);
assert.equal(menuTarget("Escape", menu, 1), -1);
const letters = [{ accessKey: "a", disabled: true }, {}, { accessKey: "B" }];
assert.equal(menuAccess("a", letters), -1);
assert.equal(menuAccess("b", letters), 2);
assert.equal(menuAccess("B", letters), 2);
assert.equal(menuAccess("Backspace", letters), -1);
const s = load("./store");
s.reload();
// A watched refresh may replace the focused row before Enter arrives.
const typing = load("./typeahead");
const typedRows = [{ name: "Straße", id: "first" }, { name: "Strand", id: "next" }];
let typedIndex = -1;
const typeKey = key => typing.typeahead({ key }, typedRows, typedIndex, i => { typedIndex = i; });
assert.equal(typeKey("s"), true);
assert.equal(typedIndex, 0);
typedRows.shift();
inputTime += 100;
assert.equal(typeKey("Enter"), true);
assert.equal(typing.typeaheadHint.value, "");
typeKey("s");
assert.equal(typeKey("Enter"), false);
typeKey("s");
inputTime += 4999;
assert.equal(typing.expirePrefix(), false);
inputTime++;
assert.equal(typing.expirePrefix(), true);
typeKey("s");
s.newTab("/");
assert.equal(typing.expirePrefix(), true);
s.closeTab();
tree["/"].push(file(".one"), file(".two"), file("backup~"));
s.reload();
assert.match(s.status.value, /1 folder.*2 files.*3 hidden.*8 bytes/);
s.selectAll();
assert.match(s.status.value, /3 selected.*1 folder.*2 files.*8 bytes/);
tree["/"].splice(3);
s.reload();
s.clearSelection();
s.clickRow(1, false, false);
assert.match(s.status.value, /a.png.*Image.*4 bytes/);
s.toggleStatusField(0);
assert.doesNotMatch(s.status.value, /a.png/);
s.toggleStatusField(0);
s.selectAll();
assert.match(s.status.value, /3 selected.*8 bytes/);
s.clearSelection();
s.newTab("/");
s.navigateTracked("/sub");
s.navigateTracked("/Templates");
s.jumpHistory(true, 2);
assert.equal(s.currentTab().cwd, "/");
assert.deepEqual(s.currentTab().forward, ["/Templates", "/sub"]);
s.goForward();
assert.equal(s.currentTab().cwd, "/sub");
s.goBack();
s.jumpHistory(false, 2);
assert.deepEqual(s.currentTab().back, ["/", "/sub"]);
s.closeTab();
s.setSortMode("name", true);
assert.deepEqual(
  s.currentTab().entries.map((item) => item.name),
  ["sub", "b.txt", "a.png"]
);
s.setSortMode("name", true);
assert.equal(s.currentTab().sortReverse, true);
s.setSortMode("name", false);
const opened = [];
const originalRequest = host.desktopRequest;
host.desktopRequest = (r) => {
  opened.push(r);
  return r.path === "/a.png" ? { ok: false, message: "Denied" } : { ok: true };
};
s.selectAll();
s.activate(0);
assert.deepEqual(
  opened.map((r) => r.path),
  ["/a.png", "/b.txt"]
);
assert.equal(s.currentTab().cwd, "/sub");
assert.match(s.error.value, /Denied/);
s.closeTab();
opened.length = 0;
s.openWith();
assert.deepEqual(
  opened.map((r) => r.handler),
  ["viewer", "viewer", "viewer"]
);
opened.length = 0;
const originalTree = tree["/"];
tree["/"] = Array.from({ length: 6 }, (_, i) => file(`${i}.txt`));
s.reload();
s.selectAll();
s.activate(0);
assert.equal(s.dialog.value.kind, "openMany");
s.closeDialog();
assert.equal(opened.length, 0);
s.activate(0);
s.clearSelection();
s.confirmOpen();
assert.equal(opened.length, 6);
tree["/"] = originalTree;
host.desktopRequest = originalRequest;
s.reload();
s.newTab("/sub");
s.navigateTracked("/");
s.setViewMode("compact");
s.closeTab();
s.reopenTab();
assert.deepEqual(s.currentTab().back, ["/sub"]);
assert.equal(s.currentTab().viewMode, "compact");
s.moveTab(-1);
assert.equal(s.active.value, 0);
s.closeOtherTabs();
assert.equal(s.tabs.value.length, 1);
s.runSearch("*.png", false);
s.tickFilesystem(0);
assert.deepEqual(
  s.currentTab().entries.map((e) => e.path),
  ["/a.png"]
);
const root = tree["/"];
tree["/"] = [
  { ...file("loop", "directory"), link: true },
  file(".hidden", "directory")
];
for (let i = 0; i < 550; i++) {
  tree["/"].push(file("dir" + i, "directory"));
  tree["/dir" + i] = [file("hit.txt")];
}
s.runSearch("hit");
for (let i = 0; i < 551; i++) s.tickFilesystem(i);
assert.equal(s.currentTab().entries.length, 550);
assert.equal(s.currentTab().selected.length, 550);
assert.ok(s.currentTab().entries.some((e) => e.path === "/dir549/hit.txt"));
tree["/"] = root;
s.runSearch("*.png");
s.tickFilesystem(1);
s.tickFilesystem(2);
assert.deepEqual(
  s.currentTab().entries.map((e) => e.path),
  ["/a.png", "/sub/a.png"]
);
s.clickRow(1, false, false);
s.setSortMode("name");
assert.equal(s.selectedEntry().path, "/sub/a.png");
load("./copy-policy").intermediateMode.value = 1;
s.verifyCopies.value = true;
s.transferSelection("/elsewhere", true);
assert.equal(submitted[0].verify, true);
assert.equal(submitted[0].direct, true);
load("./copy-policy").intermediateMode.value = 0;
s.verifyCopies.value = false;
assert.equal(submitted[0].path, "/sub/a.png");
assert.equal(submitted[0].destination, "/elsewhere/a.png");
host.desktopCapabilities = () => ({ handlers: true });
host.desktopHandlers = ({ path }) => {
  assert.equal(path, "/sub/a.png");
  return {
    ok: true,
    defaultHandler: "viewer",
    handlers: [
      { name: "Viewer", id: "viewer" },
      { name: "Editor", id: "editor" }
    ]
  };
};
s.openContextMenu(10, 10, s.currentTab().focus);
const applications = s.context.value.applications;
s.closeContextMenu();
assert.equal(applications.defaults, "Viewer");
assert.deepEqual(applications.alternatives, [{ name: "Editor", id: "editor" }]);
s.openWithApplication(applications.path, applications.alternatives[0].id);
assert.deepEqual(request, { op: "open", path: "/sub/a.png", handler: "editor" });
request = undefined;
s.openWith(true);
assert.equal(request, undefined);
s.confirmDefault();
assert.deepEqual(request, { op: "setDefault", path: "/sub/a.png", handler: "viewer" });
s.reload();
const templateFilesystem = host.filesystem;
host.filesystem = () => ({ ok: false, error: "not-found" });
s.visitTemplates();
assert.equal(s.dialog.value.kind, "aboutTemplates");
assert.equal(s.dialog.value.index, 1);
s.closeDialog();
assert.equal(s.currentTab().cwd, "/");
host.filesystem = () => ({ ok: true, entry: { kind: "directory" } });
s.visitTemplates();
assert.equal(s.dialog.value.index, 0);
s.confirmTemplates();
assert.equal(s.currentTab().cwd, "/Templates");
s.goBack();
s.explainTemplates.value = false;
s.visitTemplates();
assert.equal(s.currentTab().cwd, "/Templates");
s.goBack();
host.filesystem = templateFilesystem;
tree["/Templates"].push(file("Notes", "directory"));
tree["/Templates/Notes"] = Array.from({ length: 51 }, (_, i) => file(`Form${i}.txt`));
s.chooseTemplate();
s.nameDocument(s.dialog.value.names.indexOf("Notes/"));
assert.equal(s.dialog.value.names.length, 50);
s.templatePage(1);
assert.deepEqual(s.dialog.value.names, ["Form50.txt"]);
s.nameDocument(0);
assert.equal(s.dialog.value.value, "/Templates/Notes/Form50.txt");
assert.equal(s.promptValue.value, "Form50.txt");
s.closeDialog();
s.chooseTemplate();
s.nameDocument(s.dialog.value.names.indexOf("Notes/"));
s.templatePage(0);
s.nameDocument(s.dialog.value.names.indexOf("note.md"));
tree["/Templates"].pop();
s.commitPrompt("report.md");
assert.deepEqual(submitted, [
  {
    action: "copy",
    path: "/Templates/note.md",
    destination: "/report.md",
    expected: "rev-note.md"
  }
]);
s.clearSelection();
submitted = [];
s.trashSelected();
s.askDelete();
assert.equal(s.dialog.value.kind, "");
assert.deepEqual(submitted, []);
s.selectAll();
s.confirmTrash.value = true;
submitted = [];
s.trashSelected();
assert.equal(s.dialog.value.toTrash, true);
assert.equal(submitted.length, 0);
s.closeDialog();
s.askDelete();
assert.equal(s.dialog.value.toTrash, false);
s.closeDialog();
s.trashSelected();
const trashNames = s.dialog.value.names;
s.closeDialog();
s.confirmDelete(trashNames);
assert.deepEqual(submitted.map((t) => t.action), ["trash", "trash", "trash"]);
assert.deepEqual(submitted.map((t) => t.path), trashNames);
s.confirmTrash.value = false;
s.selectAll();
s.openPrompt("rename", "");
submitted = [];
s.commitPrompt("taken");
assert.equal(submitted.length, 0);
assert.equal(s.dialog.value.kind, "rename");
s.commitPrompt("same");
assert.equal(submitted.length, 0);
s.commitPrompt("item-{#}{e}");
assert.deepEqual(
  submitted.map((t) => t.destination),
  ["/item-1", "/item-2.txt", "/item-3.png"]
);
// A shifted sequence must move into the free name first, with source revisions intact.
const shiftRows = [file("1"), file("2"), file("3")];
assert.equal(s.submitRenameNames(shiftRows, ["/1", "/2", "/3"], ["2", "3", "4"]), "");
assert.deepEqual(submitted.map(t => [t.path, t.destination, t.expected]), [
  ["/3", "/4", "rev-3"], ["/2", "/3", "rev-2"], ["/1", "/2", "rev-1"]
]);
submitted = [];
assert.match(s.submitRenameNames(shiftRows, ["/1", "/2", "/3"], ["2", "1", "4"]), /cycle/);
assert.match(s.submitRenameNames(shiftRows, ["/1", "/2", "/3"], ["2", "3", "taken"]), /Already exists/);
assert.match(s.submitRenameNames(shiftRows, ["/1", "/1", "/3"], ["2", "3", "4"]), /Repeated source/);
assert.match(s.submitRenameNames(shiftRows, ["/1", "/2", "/2/3"], ["2", "3", "4"]), /separately/);
assert.deepEqual(submitted, []);
submitted = [];
s.pastePaths(["/one/taken", "/two/new.txt", "/three/new.txt"], false, "/");
assert.equal(s.dialog.value.kind, "conflict");
s.commitPrompt("../invalid");
assert.equal(s.dialog.value.kind, "conflict");
s.skipConflict();
assert.equal(s.promptValue.value, "new copy.txt");
assert.equal(submitted.length, 0);
s.commitPrompt("new copy.txt");
assert.deepEqual(
  submitted.map((t) => t.destination),
  ["/new.txt", "/new copy.txt"]
);
submitted = [];
s.pastePaths(["/one/taken", "/two/taken", "/three/taken", "/four/file"], false, "/");
s.applyConflicts(true);
assert.deepEqual(
  submitted.map((t) => t.destination),
  ["/taken copy", "/taken copy 2", "/taken copy 3", "/file"]
);
s.pastePaths(["/one/taken", "/two/taken", "/three/file"], false, "/");
s.applyConflicts(false);
assert.deepEqual(
  submitted.map((t) => t.destination),
  ["/file"]
);
submitted = [];
s.pastePaths(["/one/a", "/two/taken"], true, "/");
s.closeDialog();
assert.equal(submitted.length, 0);
s.reload();
s.clearSelection();
const originalFilesystem = host.filesystem;
host.filesystem = ({ path }) => ({
  ok: !path.includes(" copy"),
  entry: {
    ...file(path, path === "/sub" || path === "/other/sub" ? "directory" : "file"),
    id: path
  }
});
s.pastePaths(["/a/report", "/a/photo"], false, "/");
assert.equal(s.dialog.value.replacement, "rev-/report");
s.replaceConflict(true);
assert.deepEqual(
  submitted.map((t) => t.replace),
  ["rev-/report", "rev-/photo"]
);
s.pastePaths(["/sub"], false, "/other");
assert.ok(s.dialog.value.merge);
s.mergeConflict();
assert.equal(s.dialog.value.text, "/other/sub/a.png");
s.replaceConflict(false);
assert.equal(submitted[0].path, "/sub/a.png");
s.pastePaths(["/sub"], true, "/other");
s.mergeConflict();
s.replaceConflict(false);
assert.equal(submitted[0].action, "move");
assert.deepEqual(submitted[1], {
  action: "trash",
  path: "/sub",
  expected: "/sub",
  emptyOnly: true
});
tree["/sub/nested"] = [file("inside")];
tree["/sub"].push(file("nested", "directory"));
const mergeStat = host.filesystem;
host.filesystem = (request) => {
  const info = mergeStat(request);
  if (request.path.endsWith("/nested")) info.entry.kind = "directory";
  return info;
};
s.pastePaths(["/sub"], false, "/other");
s.mergeConflict(true);
assert.equal(s.dialog.value.text, "/other/sub/a.png");
s.replaceConflict(true);
assert.deepEqual(submitted.map(t=>t.destination), ["/other/sub/a.png", "/other/sub/nested/inside"]);
s.pastePaths(["/sub"], false, "/other");
s.dialog.value.mergeTarget = "replaced";
s.mergeConflict(true);
assert.match(s.dialog.value.note, /Destination folder changed/);
s.closeDialog();
tree["/sub"].pop();
delete tree["/sub/nested"];
host.filesystem = originalFilesystem;
tree["/sub"].push(file(".hidden"), { ...file("loop", "directory"), link: true });
s.showProperties();
s.tickFilesystem(3);
s.tickFilesystem(4);
assert.ok(s.dialog.value.lines.includes("Size: 20 bytes"));
const sizes = load("./model");
assert.equal(sizes.propertySize(0), "0 bytes");
assert.equal(sizes.propertySize(1), "1 byte");
assert.equal(sizes.propertySize(999), "999 bytes");
assert.equal(sizes.propertySize(1000), "1.0 kB (1,000 bytes)");
assert.equal(sizes.propertySize(4096), "4.1 kB (4,096 bytes)");
assert.equal(sizes.propertySize(1999), "2.0 kB (1,999 bytes)");
const large = { ...file("large.bin"), size: 16777216 };
s.showProperties([{ ...file("a.png"), path: "/sub/a.png", size: large.size, allocatedSize: 4096 }]);
assert.ok(s.dialog.value.lines.includes("Size: 16.8 MB (16,777,216 bytes)"));
assert.ok(s.dialog.value.lines.includes("Size on disk: 4.1 kB (4,096 bytes)"));
s.showProperties([{ ...file("a.png"), path: "/sub/a.png", size: large.size, allocatedSize: 0 }]);
assert.ok(s.dialog.value.lines.includes("Size on disk: 0 bytes"));
sizes.binarySizes.value = true;
assert.equal(sizes.propertySize(1023), "1023 bytes");
assert.equal(sizes.propertySize(1024), "1.0 KiB (1,024 bytes)");
tree["/sub"].push(large);
s.showProperties([{ ...file("sub"), kind: "dir", path: "/sub" }]);
assert.equal(s.dialog.value.volumePath, "/sub");
s.tickFilesystem(4);
assert.ok(s.dialog.value.lines.includes("Size: 16.0 MiB (16,777,228 bytes)"));
assert.ok(!s.dialog.value.lines.some(line => line.startsWith("Size on disk:")));
tree["/sub"].pop();
tree["/sub"][0].allocatedSize = 4096;
tree["/sub"][1].allocatedSize = 4096;
tree["/sub"][2].allocatedSize = 0;
sizes.binarySizes.value = false;
s.showProperties([
  { ...file("sub"), kind: "dir", path: "/sub", mode: 0o750, allocatedSize: 4096 },
  { ...file("a.png"), path: "/sub/a.png", mode: 0o640 }
]);
s.tickFilesystem(4);
assert.deepEqual(s.dialog.value.names, ["/sub", "/sub/a.png"]);
assert.ok(s.dialog.value.lines.includes("Location: Multiple folders"));
assert.ok(s.dialog.value.lines.includes("Type: Mixed"));
assert.ok(s.dialog.value.lines.includes("Size: 12 bytes"));
assert.ok(s.dialog.value.lines.includes("Size on disk: 8.2 kB (8,192 bytes)"));
assert.ok(s.dialog.value.lines.includes("Files and other items: 3"));
const inspected = s.dialog.value.propertyItems;
s.closeDialog();
s.includePermissionContents.value = true;
s.editPermissions([inspected[0]]);
assert.equal(s.recursivePermissions.value, true);
assert.equal(s.childMode.value, "");
s.commitPrompt("750");
assert.match(s.dialog.value.note, /three digits/);
s.closeDialog();
s.editPermissions(inspected);
assert.equal(s.recursivePermissions.value, false);
s.includePermissionContents.value = false;
assert.deepEqual(s.dialog.value.names, ["/sub", "/sub/a.png"]);
assert.equal(s.permissionMixed(0o100), true);
assert.equal(s.permissionSet(0o040), true);
s.togglePermission(0o100);
assert.equal(s.permissionSet(0o100), true);
s.togglePermission(0o100);
assert.equal(s.permissionSet(0o100), false);
assert.equal(s.permissionMixed(0o100), false);
s.togglePermission(0o100);
assert.equal(s.permissionMixed(0o100), true);
s.togglePermission(0o020);
s.togglePermission(0o040);
s.commitPrompt("");
assert.deepEqual(submitted.map(t => t.mode), [0o730,0o620]);
s.editPermissions(inspected);
s.togglePermission(0o100);
s.commitPrompt("");
assert.deepEqual(submitted.map(t => t.mode), [0o740]);
s.editPermissions(inspected);
s.togglePermission(0o100);
s.commitPrompt("600");
assert.deepEqual(submitted.map(t => t.mode), [0o600,0o600]);
s.closeDialog();
let closed = 0;
host.filesystem = ({ action, handle }) => {
  if (action === "close") closed = handle;
  return { ok: true, entries: [], cursor: 42 };
};
s.showProperties();
s.tickFilesystem(5);
s.closeDialog();
assert.equal(closed, 42);
host.filesystem = () => ({ ok: false, message: "Denied" });
s.showProperties();
s.tickFilesystem(6);
assert.ok(s.dialog.value.lines.includes("Partial size: 0 bytes"));
assert.ok(!s.dialog.value.lines.some(line => line.startsWith("Size on disk:")));
const d = load("./devices");
const drive = d.deviceKey({ id: 1, uuid: "volume-1", path: "" });
d.toggleDevice(drive);
assert.equal(
  d.deviceVisible(d.deviceKey({ id: 5, uuid: "volume-1", path: "/media/disk" })),
  false
);
assert.equal(
  d.deviceVisible(d.deviceKey({ id: 1, uuid: "volume-2", path: "/media/disk" })),
  true
);
assert.deepEqual(
  d.savedDeviceKeys([
    drive,
    "session:4",
    "dav://user:pass@localhost/",
    "dav://localhost/",
    "/"
  ]),
  [drive, "dav://localhost/", "/"]
);
d.toggleDevice(drive);
host.desktopCapabilities = () => ({ devices: true, volumes: true });
host.desktopDevices = () => ({ ok: true, devices: [] });
host.desktopVolumes = () => ({
  ok: true,
  volumes: [
    { path: "/", free: 100 },
    { path: "/disk", free: 200 }
  ]
});
d.tickDevices(0);
assert.equal(d.freeSpace("/disk/a"), "200 bytes free");
assert.equal(d.freeSpace("/disk2"), "100 bytes free");
assert.equal(d.freeSpace("dav://files/Documents/"), "");
let deviceRequests = [];
host.desktopDevice = (r) => {
  deviceRequests.push(r);
  return { ok: true, pending: r.op === "connect", path: "/sub" };
};
s.closeDialog();
d.enterLocation("smb://server/share");
assert.equal(d.deviceBusy.value, true);
d.cancelDevice();
assert.equal(s.currentTab().cwd, "/");
assert.equal(deviceRequests[1].op, "cancelDevice");
d.enterLocation("sftp://server/");
d.tickDevices(2);
assert.equal(s.currentTab().cwd, "/sub");
assert.equal(d.deviceBusy.value, false);
d.enterLocation("sftp://server/");
s.newTab("/");
d.tickDevices(3);
assert.equal(s.currentTab().cwd, "/");
const removable = { id: 70, volumeId: 70, shouldAutomount: true, canMount: true, mounted: false };
let plugged = [removable];
host.desktopDevices = () => ({ ok: true, devices: plugged });
const oldRequestCount = deviceRequests.length;
d.setManagerActive(true);
d.tickDevices(6000);
d.automount.value = true;
d.tickDevices(12000);
assert.equal(deviceRequests.length, oldRequestCount);
plugged = [...plugged, { ...removable, id: 71, volumeId: 71 }];
d.tickDevices(18000);
assert.deepEqual(deviceRequests.at(-1), { op: "mount", device: 71 });
assert.equal(s.currentTab().cwd, "/");
plugged[1] = { ...plugged[1], id: 75, mounted: true, canMount: false, shouldAutomount: false };
d.tickDevices(24000);
plugged = [removable, { ...removable, id:71, volumeId:71 }];
d.tickDevices(30000);
d.setManagerActive(false);
plugged = [...plugged, { ...removable, id:72, volumeId:72 }];
d.tickDevices(36000);
assert.equal(deviceRequests.length, oldRequestCount + 1);
assert.equal(d.ejectLabel({ canEject: true }), "Eject");
assert.match(d.freeSpace("dav://host/", { free: 2048 }), /free$/);
assert.equal(d.freeSpace("dav://host/"), "");
assert.equal(d.ejectLabel({ canEject: true, stop: "remove" }), "Safely Remove");
{
  const before = host.desktopRequest;
  let sent;
  host.desktopRequest = (request) => ((sent = request), { ok: true });
  s.searchWithCatfish("-old report");
  assert.deepEqual(sent.argv, ["catfish", "--path=" + s.currentTab().cwd, "--start", "-old report"]);
  host.desktopRequest = before;
}
d.toggleVolumeManager();
assert.equal(d.automount.value, false);
const oldDesktopRequest = host.desktopRequest;
const managed = [];
host.desktopRequest = (request) => {
  managed.push(request.op);
  return managed.length < 3 ? { ok: true } : { ok: false, message: "Install thunar-volman" };
};
d.tickDevices(36100);
assert.equal(managed.length, 0);
d.setManagerActive(true);
plugged = [...plugged, { ...removable, id:73, volumeId:73 }];
for (const time of [42000, 42500, 43000, 44000, 45000, 46000]) d.tickDevices(time);
assert.deepEqual(managed, Array(3).fill("pollVolumeManager"));
assert.equal(s.error.value, "Install thunar-volman");
assert.equal(deviceRequests.length, oldRequestCount + 1);
s.error.value = "";
d.setManagerActive(false);
d.toggleAutomount();
assert.equal(d.volumeManager.value, false);
d.toggleAutomount();
host.desktopRequest = oldDesktopRequest;
const network = load("./network-core.c");
const discovery = [];
const shares = [{ name: "Windows Network", uri: "smb:///", browse: true }];
host.desktopCapabilities = () => ({ devices: true, network: true });
host.desktopNetwork = (request) => {
  discovery.push(request);
  return { ok: true, pending: request.op === "browseNetwork", locations: shares };
};
d.enterLocation("network:///");
network.tickNetwork();
assert.equal(discovery[0].uri, "network:///");
network.tickNetwork();
assert.deepEqual(network.networkListing("network:///").locations, shares);
network.openLocation(shares[0]);
network.tickNetwork();
assert.equal(discovery[2].uri, "smb:///");
s.goBack();
network.tickNetwork();
assert.equal(discovery[3].op, "cancelNetwork");
assert.equal(discovery[4].uri, "network:///");
s.navigateTracked("/");
network.tickNetwork();
assert.equal(discovery[5].op, "cancelNetwork");
assert.equal(network.discovery.value, "");
const navWindow = load("./navigation");
s.closeOtherTabs();
host.desktopCapabilities = () => ({ newWindow: true });
assert.equal(navWindow.canDetach(), false);
s.newTab("/sub");
host.desktopRequest = () => ({ ok: false, message: "Launch failed" });
navWindow.detachTab();
assert.equal(s.error.value, "Launch failed");
assert.equal(s.tabs.value.length, 2);
host.desktopRequest = (r) => {
  request = r;
  return { ok: true };
};
navWindow.detachTab();
assert.deepEqual(request, { op: "newWindow", path: "/sub" });
assert.equal(s.tabs.value.length, 1);
assert.equal(s.currentTab().cwd, "/");
const oldRoot = tree["/"];
tree["/"] = [file("Templates", "directory"), file("sub", "directory")];
s.reload();
// Returning to a folder waits for its complete listing. A more recent
// selection wins, even if it is empty or made before the last page arrives.
s.newTab("/Templates");
s.goUp();
navWindow.tickPanes(0);
assert.deepEqual(s.selectedNames(), ["Templates"]);
s.navigateTracked("/sub");
s.goBack();
navWindow.tickPanes(0);
assert.deepEqual(s.selectedNames(), ["sub"]);
s.goBack();
s.goForward();
s.currentTab().directory.loading = true;
navWindow.tickPanes(0);
assert.deepEqual(s.selectedNames(), []);
s.currentTab().directory.loading = false;
navWindow.tickPanes(0);
assert.deepEqual(s.selectedNames(), ["sub"]);
for (const choose of [true, false]) {
  s.navigateTracked("/sub");
  s.goUp();
  if (choose) s.clickRow(0, false, false);
  else s.clearSelection();
  navWindow.tickPanes(0);
  assert.deepEqual(s.selectedNames(), choose ? [s.currentTab().entries[0].name] : []);
}
s.navigateTracked("/sub");
const vanished = tree["/"].pop();
s.goUp();
navWindow.tickPanes(0);
tree["/"].push(vanished);
s.reload();
navWindow.tickPanes(0);
assert.deepEqual(s.selectedNames(), []);
s.closeTab();
s.selectAll();
s.openSelectedFolders(false);
assert.deepEqual(
  s.tabs.value.map((t) => t.cwd),
  ["/", "/Templates", "/sub"]
);
s.closeTab();
s.closeTab();
const windows = [];
host.desktopRequest = (r) => {
  windows.push(r);
  return { ok: true };
};
navWindow.newWindow(true);
assert.deepEqual(
  windows.map((r) => r.path),
  ["/Templates", "/sub"]
);
assert.ok(windows.every((r) => r.op === "newWindow"));
s.openFolderBatch(Array(6).fill("/sub"), true);
assert.equal(s.dialog.value.kind, "openMany");
assert.equal(windows.length, 2);
s.closeDialog();
host.desktopRequest = (r) => {
  request = r;
  return { ok: true };
};
tree["/"] = oldRoot;
const program = { ...file("my program;test"), mode: 0o700 };
tree["/"] = [program];
s.reload();
host.desktopCapabilities = () => ({ actions: true });
host.filesystem = () => ({ ok: true, entry: program });
s.askRun(0);
assert.equal(s.dialog.value.kind, "execute");
program.revision = "changed";
s.confirmRun();
assert.match(s.error.value, /changed/);
assert.equal(request.op, "newWindow");
s.askRun(0);
s.confirmRun();
assert.deepEqual(request, { op: "action", path: "/", argv: ["/my program;test"] });
host.desktopCapabilities = () => ({ actions: true, handlers: true });
host.desktopHandlers = () => ({ ok: true, mime: "application/x-shellscript" });
s.askScripts.value = true;
s.activate(0);
assert.equal(s.dialog.value.kind, "execute");
s.closeDialog();
host.desktopHandlers = () => ({ ok: true, mime: "text/plain" });
s.activate(0);
assert.equal(request.op, "open");
s.askScripts.value = false;
program.mode = 0o600;
s.reload();
assert.equal(s.canRun(0), false);
// Launchers run without a question only after their contents were approved.
{
  tree["/"] = [file("tool.desktop")];
  s.reload();
  host.desktopCapabilities = () => ({ launchers: true, devices: true });
  let review = { ok: true, command: "tool", version: "v1", trusted: true };
  host.inspectLauncher = () => review;
  request = undefined;
  s.activate(0);
  assert.equal(s.dialog.value.kind, "");
  assert.deepEqual(request, { op: "runLauncher", path: "/tool.desktop", version: "v1" });
  review = { ...review, version: "v2", trusted: false };
  request = undefined;
  s.activate(0);
  assert.equal(s.dialog.value.kind, "execute");
  assert.equal(request, undefined);
  s.confirmRun(false, true);
  assert.deepEqual(request, {
    op: "runLauncher",
    path: "/tool.desktop",
    version: "v2",
    trust: true
  });
  review = { ...review, command: "https://example.org", url: "https://example.org" };
  s.activate(0);
  assert.equal(s.dialog.value.title, "Open this link?");
  s.confirmRun();
  assert.equal(request.trust, false);
  request = undefined;
  review = { ...review, url: "sftp://host/files" };
  s.activate(0);
  assert.equal(s.linkedAddress.value, "sftp://host/files");
  assert.equal(s.dialog.value.kind, "");
  assert.equal(request, undefined);
  s.linkedAddress.value = "";
}
const uris = load("./locations.c");
assert.equal(
  uris.localFilePath("file://localhost/Users/a%20b/%23%C3%A9"),
  "/Users/a b/#é"
);
for (const invalid of [
  "file://server/home",
  "file:///xx%00",
  "file:///bad%",
  "file:///foo%2fbar",
  "file:///tmp?arg",
  "smb://share"
])
  assert.equal(uris.localFilePath(invalid), "");
assert.deepEqual(
  uris.gtkBookmarks("file:///two%20words New label\r\nsmb://remote/share\nfile:///A\n"),
  [
    { path: "/two words", label: "New label" },
    { path: "smb://remote/share", label: "" },
    { path: "/A", label: "" }
  ]
);
for (const addr of [
  "sftp://a:pw@host",
  "dav://a%3Apw@host",
  "smb:///",
  "smb://host/a%2fb",
  "dav://host/a%00",
  "dav://host/%",
  "dav://host/a?token",
  "dav://host/#frag",
  "https://host"
])
  assert.equal(uris.serverAddress(addr), false, addr);
assert.equal(uris.serverAddress("sftp://me@[::1]:22/two%20words/"), true);
assert.equal(s.bookmarkLabel("dav://server/a%20folder/", true), "a folder");
const jobs = [];
let conflict = false;
host.filesystem = ({ path }) =>
  path.startsWith("/to/") && path !== "/to/beta/nested"
    ? { ok: conflict, entry: file("existing") }
    : { ok: true, entry: file(path.slice(1)) };
host.startFileJob = (tasks) => {
  const job = {
    status: "running",
    results: [],
    inverse: [],
    completed: 0,
    total: tasks.length,
    committed: 0,
    bytes: 0,
    tasks
  };
  jobs.push(job);
  return job;
};
host.stepFileJob = (job) => {
  if (job.status === "running") job.bytes += 100;
};
host.cancelFileJob = (job) => {
  job.status = "cancelled";
};
s.pastePaths(["/alpha"], false, "/to");
s.togglePause();
s.tickFilesystem(555);
assert.equal(jobs[0].bytes, 100);
s.pastePaths(["/beta"], true, "/to");
s.pastePaths(["/gamma"], false, "/to");
assert.equal(s.queued.value[0].tasks[0].expected, "rev-beta");
s.removeQueued(1);
s.cancelOperation();
assert.equal(s.paused.value, false);
assert.match(s.operations.value[0], /cancelled/);
conflict = true;
s.tickFilesystem(556);
assert.equal(s.dialog.value.kind, "conflict");
assert.equal(s.dialog.value.text, "/to/beta");
assert.equal(jobs.length, 1);
s.skipConflict();
assert.equal(s.queued.value.length, 0);
conflict = false;
const policy = load("./copy-policy");
policy.copyMode.value = 1;
s.pastePaths(["/alpha"], false, "/to");
s.togglePause();
s.pastePaths(["/beta"], false, "/to");
assert.equal(jobs.length, 3);
assert.match(s.secondProgress.value, /beta/);
s.tickFilesystem(557);
assert.equal(jobs[1].bytes, 100);
assert.equal(jobs[2].bytes, 200);
s.pauseSecond();
s.cancelOperation();
assert.equal(s.paused.value, true);
assert.equal(s.busy.value, true);
assert.equal(s.secondProgress.value, "");
s.pastePaths(["/nested/beta"], false, "/to");
assert.equal(s.queued.value.length, 1);
s.removeQueued(0);
s.pastePaths(["/one/same", "/two/same"], false, "/to");
assert.equal(s.queued.value.length, 1);
s.removeQueued(0);
s.pastePaths(["/to/beta/nested"], false, "/to");
assert.equal(s.queued.value.length, 1);
s.removeQueued(0);
s.pastePaths(["/gamma"], false, "/to");
assert.equal(jobs.length, 4);
s.cancelSecond();
assert.equal(jobs[3].status, "cancelled");
assert.equal(jobs[2].status, "running");
s.cancelOperation();
assert.equal(s.busy.value, false);
const oldStat = host.filesystem;
host.filesystem = ({ path }) => ({ok:true,entry:{device:path.startsWith("/disk/") ? "b" : "a"}});
const firstDisk = [{ path:"/a", destination:"/out/a" }];
const sameDisk = [{ path:"/b", destination:"/out/b" }];
const nextDisk = [{ path:"/disk/b", destination:"/disk/out/b" }];
const across = [{ path:"/a", destination:"/disk/out/a" }];
for (const [mode, same, other, shared] of [[0,false,false,false],[1,true,true,true],[2,true,true,true],[3,true,false,false],[4,false,true,false]]) {
  policy.copyMode.value = mode;
  assert.equal(policy.allowParallelCopy(firstDisk,sameDisk), same);
  assert.equal(policy.allowParallelCopy(firstDisk,nextDisk), other);
  assert.equal(policy.allowParallelCopy(firstDisk,across), shared);
}
policy.copyMode.value = 2;
const savedMounts = d.devices.value;
d.devices.value = [{ path: "/disk", uri: "dav://server/" }];
assert.equal(policy.allowParallelCopy(firstDisk,nextDisk),false);
d.devices.value = savedMounts;
const savedVolumes = d.volumes.value;
d.volumes.value = [{path:"/disk",removable:true}];
assert.equal(policy.allowParallelCopy(firstDisk,nextDisk),false);
assert.equal(policy.allowParallelCopy(firstDisk,sameDisk),true);
d.volumes.value = savedVolumes;
host.filesystem = oldStat;
assert.equal(policy.allowParallelCopy(firstDisk,sameDisk),false);
policy.copyMode.value = 0;
const { userFolders } = load("./locations.c");
assert.deepEqual(
  userFolders(
    `
# Configured folders
XDG_DESKTOP_DIR="$HOME/Arbeitsfläche"
XDG_DOWNLOAD_DIR="/shared/folder name" # custom
XDG_TEMPLATES_DIR="$HOME/"
XDG_MUSIC_DIR="$(command)"
XDG_VIDEOS_DIR="$HOME/escaped\\\"quote"
XDG_PICTURES_DIR="relative"
`,
    "/home/user"
  ),
  {
    XDG_DESKTOP_DIR: "/home/user/Arbeitsfläche",
    XDG_DOWNLOAD_DIR: "/shared/folder name",
    XDG_TEMPLATES_DIR: "/home/user/",
    XDG_VIDEOS_DIR: '/home/user/escaped"quote'
  }
);
const modelSearch = load("./model");
const regularFs = host.filesystem;
const link = { ...file("shortcut", "other"), link: true };
host.filesystem = (r) => {
  assert.deepEqual(r, { action: "linkTarget", path: "/shortcut", expected: link.revision });
  return { ok: true, path: "/sub", entry: file("sub", "directory") };
};
const shown = modelSearch.directoryEntries({ path: "/", entries: [file("a"), link] }, false, "name");
host.filesystem = regularFs;
assert.equal(shown[0].kind, "other");
assert.equal(shown[0].revision, link.revision);
assert.equal(shown[0].targetFolder, true);
assert.equal(shown[0].targetRevision, "rev-sub");
for (const selected of [[], [true, true]]) {
  const summary = s.listingMessage({ cwd: "/", entries: shown, selected });
  assert.match(summary, /1 folder.*1 file.*4 bytes/);
}
const orderedNames = [
  "file", "file.txt", "file0", "file00", "file1", "file01", "file1.txt", "file01.txt",
  "file001a", "file1b", "file2", "file10", "file99999999999999999999",
  "file100000000000000000000", "file-1", "Straße1", "STRASSE2", "Straße10", "α2", "Α10"
];
for (const reverse of [false, true]) {
  const rows = orderedNames.map(name => file(name));
  const sorted = modelSearch.sortedEntries(rows.reverse(), "name", reverse);
  assert.deepEqual(sorted.map(row => row.name), reverse ? [...orderedNames].reverse() : orderedNames);
}
assert.equal(modelSearch.searchMatches("[a-c]*.txt", "B.txt", true, false), true);
assert.equal(modelSearch.searchMatches("[a-c]*.txt", "B.txt", true, true), false);
assert.equal(modelSearch.searchMatches("[a-c][1-3].txt", "B2.txt", true, false), true);
assert.equal(modelSearch.searchMatches("[a-c][1-3].txt", "B5.txt", true, false), false);
assert.equal(modelSearch.searchMatches("*?.txt", "🌸.txt", true, false), true);
assert.equal(modelSearch.searchMatches("*??.txt", "🌸.txt", true, false), false);
assert.equal(modelSearch.matchSelectionPattern("?.txt", "🌸.txt", false, false), true);
assert.equal(modelSearch.matchSelectionPattern("[ab].txt", "a.txt", false, false), false);
assert.equal(modelSearch.matchSelectionPattern("[ab].txt", "[AB].txt", false, false), true);
const shortcuts = load("./shortcut-state.c");
const bindings = load("./shortcuts.c");
for (const [key, expected] of [
  ["Ctrl+KP_Add", "Ctrl+="],
  ["Ctrl+KP_Subtract", "Ctrl+-"],
  ["Ctrl+KP_0", "Ctrl+0"],
  ["Shift+KP_Delete", "Shift+Delete"],
  ["KP_Delete", "Delete"],
  ["Ctrl+Shift+ISO_Left_Tab", "Ctrl+Shift+Tab"],
  ["Reload", "BrowserRefresh"],
  ["Back", "BrowserBack"],
  ["Forward", "BrowserForward"],
  ["Search", "BrowserSearch"]
]) {
  assert.equal(shortcuts.resolveShortcut(key), expected);
}
assert.equal(bindings.editorKey({ key: "KP_Add", ctrlKey: true }), "Ctrl+=");
assert.equal(bindings.editorKey({ key: "KP_Delete" }), "");
for (const [id, name] of shortcuts.baseCommands()) {
  if (id.startsWith("menu.")) {
    assert.equal(bindings.assigned({}, id), "");
    continue;
  }
  assert(shortcuts.allowed(id), id);
  assert.equal(shortcuts.shortcutOwner({}, id), name);
}
assert.equal(shortcuts.shortcutOwner({}, "Ctrl+Q"), "Close window");
assert.equal(shortcuts.shortcutOwner({}, "Ctrl+Shift+W"), "Close all windows");
assert.equal(shortcuts.shortcutOwner({}, "Ctrl+R"), "Reload · alternate");
assert.equal(shortcuts.shortcutOwner({}, "F10"), "Open File menu");
assert.equal(shortcuts.allowed("Shift+F10"), false);
assert.equal(shortcuts.allowed("Escape"), false);
assert.equal(shortcuts.allowed("Ctrl+Alt+K"), true);
for (const value of ["Shift+F13", "F35", "Ctrl+F7", "Alt+J", "Shift+F8", "Alt+Shift+F12", "Ctrl+Alt+Shift+F1", "Ctrl+Shift+F10"]) {
  assert.equal(shortcuts.allowed(value), true, value);
}
for (const value of ["Alt+1", "Alt+9", "Ctrl+F0", "Alt+F01", "Ctrl+F1.5", "Shift+F36", "F", "Shift+K", "Ctrl+Ctrl+K", "Alt+Ctrl+F7"]) {
  assert.equal(shortcuts.allowed(value), false, value);
}
assert.equal(shortcuts.activeOwner("Ctrl+Shift+N"), "New folder");
const savedKeys = host.readData;
for (const invalid of ["{", "null", "42", "[]", '"wrong"']) {
  host.readData = () => invalid;
  shortcuts.loadShortcuts([{ shortcut: "Ctrl+N" }]);
  assert.equal(shortcuts.resolveShortcut("Ctrl+N"), "");
  assert.equal(shortcuts.resolveShortcut("F2"), "F2");
}
host.readData = () => JSON.stringify({ "Alt+ArrowUp": "Ctrl+F7", "Alt+Home": "Alt+J", "menu.4.desktop": "Shift+F8" });
shortcuts.loadShortcuts([]);
assert.equal(shortcuts.resolveShortcut("Ctrl+F7"), "Alt+ArrowUp");
assert.equal(shortcuts.resolveShortcut("Alt+J"), "Alt+Home");
assert.equal(shortcuts.resolveShortcut("Shift+F8"), "menu.4.desktop");
assert.equal(shortcuts.activeOwner("Ctrl+F7"), "Open parent");
assert.equal(shortcuts.resolveShortcut("Alt+ArrowUp"), "");
assert.equal(shortcuts.resolveShortcut("F4"), "F4");
host.readData = () => JSON.stringify({ "Ctrl+R": "F7", "F10": "Ctrl+R", "BrowserBack": "" });
shortcuts.loadShortcuts([]);
assert.equal(shortcuts.resolveShortcut("F7"), "Ctrl+R");
assert.equal(shortcuts.resolveShortcut("Ctrl+R"), "F10");
assert.equal(shortcuts.resolveShortcut("F10"), "");
assert.equal(shortcuts.resolveShortcut("F5"), "F5");
assert.equal(shortcuts.resolveShortcut("BrowserBack"), "");
assert.equal(shortcuts.resolveShortcut("Backspace"), "Backspace");
assert.equal(shortcuts.resolveShortcut("Alt+ArrowLeft"), "Alt+ArrowLeft");
host.readData = savedKeys;
shortcuts.loadShortcuts([]);
assert.equal(shortcuts.shortcutLabel("Back", "Alt+ArrowLeft"), "Back  Alt+Left");
assert.equal(shortcuts.shortcutLabel("Zoom in", "Ctrl+="), "Zoom in  Ctrl++");
host.readData = () => JSON.stringify({ "Ctrl+=": "F7", "Alt+Enter": "Ctrl+K", "menu.3.highlights": "Alt+Enter" });
shortcuts.loadShortcuts([]);
assert.equal(shortcuts.resolveShortcut("Ctrl+KP_Add"), "");
for (const key of ["+", "="]) assert.equal(shortcuts.resolveShortcut(bindings.chord({ ctrlKey: true, shiftKey: true, key })), "");
assert.equal(shortcuts.resolveShortcut("F7"), "Ctrl+=");
assert.equal(shortcuts.resolveShortcut("Ctrl+K"), "Alt+Enter");
assert.equal(shortcuts.resolveShortcut("Alt+Enter"), "menu.3.highlights");
host.readData = () => JSON.stringify({ "menu.sort.extension": "F7", "menu.status.3": "F8" });
shortcuts.loadShortcuts([]);
assert.equal(shortcuts.resolveShortcut("F7"), "menu.sort.extension");
assert.equal(shortcuts.resolveShortcut("F8"), "menu.status.3");
const previousSort = s.currentTab().sortMode;
const previousReverse = s.currentTab().sortReverse;
s.sortCommand("extension");
assert.equal(s.currentTab().sortMode, "extension");
s.sortCommand("descending");
assert.equal(s.currentTab().sortReverse, true);
s.sortCommand("reverse");
assert.equal(s.currentTab().sortReverse, false);
s.sortCommand("deleted");
assert.equal(s.currentTab().sortMode, "extension");
s.setSortMode(previousSort, previousReverse);
host.readData = () => JSON.stringify({ "menu.1.newFile": "F8", "menu.4.templates": "Ctrl+Alt+K" });
shortcuts.loadShortcuts([]);
assert.equal(shortcuts.resolveShortcut("F8"), "menu.1.newFile");
assert.equal(shortcuts.resolveShortcut("Ctrl+Alt+K"), "menu.4.templates");
assert.equal(shortcuts.shortcutLabel("New file", "menu.1.newFile"), "New file  F8");
host.readData = () => JSON.stringify({
  "menu.2.cut": "F7", "menu.1.moveToTrash": "F8", "menu.1.removeRecent": "F11"
});
shortcuts.loadShortcuts([]);
assert.equal(shortcuts.resolveShortcut("F7"), "menu.2.cut");
assert.equal(shortcuts.resolveShortcut("F8"), "menu.1.moveToTrash");
assert.equal(shortcuts.resolveShortcut("F11"), "menu.1.removeRecent");
assert.equal(shortcuts.resolveShortcut("Ctrl+X"), "Ctrl+X");
assert.equal(shortcuts.resolveShortcut("Delete"), "Delete");
host.readData = () => JSON.stringify({ F2: "F7", F3: "", "Ctrl+Shift+N": "Ctrl+K" });
shortcuts.loadShortcuts([]);
assert.equal(shortcuts.resolveShortcut("F2"), "");
assert.equal(shortcuts.resolveShortcut("F7"), "F2");
assert.equal(shortcuts.resolveShortcut("Ctrl+K"), "Ctrl+Shift+N");
assert.equal(shortcuts.shortcutLabel("Rename", "F2"), "Rename  F7");
assert.equal(shortcuts.resolveShortcut("F3"), "");
host.readData = () => JSON.stringify({ F2: "F3" });
shortcuts.loadShortcuts([]);
assert.equal(shortcuts.resolveShortcut("F2"), "F2");
host.readData = () => JSON.stringify({ "Ctrl+Shift+W": "Ctrl+K" });
shortcuts.loadShortcuts([]);
assert.equal(shortcuts.resolveShortcut("Ctrl+K"), "Ctrl+Q");
assert.equal(shortcuts.resolveShortcut("Ctrl+Shift+W"), "");
const savedBookmarkKeys = host.writeData;
let persistedKeys;
host.writeData = (_, key, text) => {
  if (key === "shortcuts") persistedKeys = JSON.parse(text);
};
const project = "/drafts.v1";
const share = "dav://example.test/Design%20notes/";
s.addFolderBookmarks([project, share]);
const folderKey = bindings.bookmarkCommand(project);
const shareKey = bindings.bookmarkCommand(share);
host.readData = () => JSON.stringify({ [folderKey]: "F7", [shareKey]: "F8" });
shortcuts.loadShortcuts([]);
s.renameBookmark(s.bookmarks.value.indexOf(project), "Notes");
s.moveBookmark(s.bookmarks.value.indexOf(share), -1);
assert.equal(shortcuts.resolveShortcut("F7"), folderKey);
assert.equal(shortcuts.activeOwner("F7"), "Bookmark · Notes (/drafts.v1)");
assert.equal(shortcuts.resolveShortcut("F8"), shareKey);
assert.equal(shortcuts.withoutConflicts(shortcuts.draftBindings(), [{shortcut: "F8"}])[shareKey], "");
s.removeBookmark(s.bookmarks.value.indexOf(project));
assert.equal(persistedKeys[folderKey], undefined);
assert.equal(persistedKeys[shareKey], "F8");
assert.equal(shortcuts.activeOwner("F7"), "");
s.removeBookmark(s.bookmarks.value.indexOf(share));
host.writeData = savedBookmarkKeys;
host.readData = savedKeys;

assert.deepEqual(shortcuts.withoutConflicts({}, [{ shortcut: "Ctrl+Shift+A" }]), {
  "Ctrl+Shift+A": ""
});
const remote = "dav://files/test/";
const sample = ["A", "B", "C"].map((name) => ({
  name,
  uri: remote + name,
  revision: "selected-" + name,
  file: true,
  browse: false
}));
s.visitMounted(remote, "Test");
network.markLocations(sample, "row", 2);
network.markLocations(sample, "row", 1, false, true);
assert.deepEqual(network.selectedLocations(s.currentTab(), sample), sample.slice(1));
network.markLocations(sample, "invert");
assert.deepEqual(network.selectedLocations(s.currentTab(), sample), [sample[0]]);
const requests = [];
host.desktopNetwork = (r) => {
  requests.push(r);
  return { ok: true, pending: r.op === "download", locations: [] };
};
s.verifyServerCopies.value = true;
policy.intermediateMode.value = 2;
network.downloadFiles(sample, "/sub");
policy.intermediateMode.value = 0;
assert.equal(requests[0].direct, true);
assert.equal(requests[0].expected, "selected-A");
s.verifyServerCopies.value = false;
assert.equal(requests[0].verify, true);
network.tickNetwork();
assert.deepEqual(
  requests.map((r) => r.op),
  ["download", "pollNetwork", "download"]
);
assert.equal(requests[2].uri, sample[1].uri);
assert.equal(requests[2].verify, true);
network.stopDiscovery();
assert.equal(requests[3].op, "cancelNetwork");
network.downloadFiles([sample[0], { ...sample[1], file: false }], "/sub");
assert.equal(requests.length, 4);
assert.match(s.error.value, /mounted server/);
const previousTab = s.currentTab().id;
const childFolder = { revision: "folder-version", name: "Folder", uri: remote + "Folder/", browse: true };
network.downloadFiles([childFolder, sample[0]], "/sub");
assert.equal(requests[4].uri, childFolder.uri);
assert.equal(requests[4].verify, undefined);
network.tickNetwork();
assert.equal(requests[6].uri, sample[0].uri);
network.tickNetwork();
const normalNetwork = host.desktopNetwork;
const queuedRequests = [];
host.desktopNetwork = (request) => {
  queuedRequests.push(request);
  return { ok: true, pending: request.op !== "pollNetwork", locations: [] };
};
network.downloadFiles([sample[0]], "/sub");
network.downloadFiles([sample[1]], "/other");
s.verifyServerCopies.value = true;
network.uploadFiles(remote, ["/picture.png"]);
s.verifyServerCopies.value = false;
assert.equal(network.serverQueue.value.length, 2);
assert.match(network.queuedServerLabel(network.serverQueue.value[1]), /picture.png/);
network.removeServerBatch(0);
assert.equal(queuedRequests.length, 1);
network.tickNetwork();
network.tickNetwork();
assert.equal(queuedRequests[2].op, "upload");
assert.equal(queuedRequests[2].verify, true);
assert.equal(network.serverQueue.value.length, 0);
network.tickNetwork();
const pauseEvents = [];
host.desktopNetwork = (request) => {
  pauseEvents.push(request.paused ?? request.op);
  return { ok: true, pending: pauseEvents.length !== 5, locations: [] };
};
network.downloadFiles([childFolder, sample[0]], "/sub");
network.toggleServerPause();
network.tickNetwork();
assert.match(network.serverProgress(), /Paused/);
network.tickNetwork();
network.toggleServerPause();
network.tickNetwork();
network.toggleServerPause();
network.tickNetwork();
network.tickNetwork();
assert.deepEqual(pauseEvents, ["download", true, "pollNetwork", false, true]);
network.toggleServerPause();
network.tickNetwork();
assert.equal(pauseEvents[5], "download");
network.toggleServerPause();
network.tickNetwork();
network.stopDiscovery();
assert.equal(pauseEvents[7], "cancelNetwork");
assert.equal(network.serverPaused.value, false);
let polls = 0;
host.desktopNetwork = (request) => {
  if (request.op === "pollNetwork") polls++;
  else polls = 0;
  return { ok: true, pending: polls < 2, transferred: polls * 20, locations: [] };
};
network.downloadFiles([childFolder, sample[0]], "/sub");
network.tickNetwork();
assert.match(network.serverProgress(), /20 bytes written/);
network.tickNetwork();
assert.match(s.operations.value[0], /40 bytes written/);
assert.match(network.serverProgress(), /2 of 2/);
assert.doesNotMatch(network.serverProgress(), /written/);
network.tickNetwork();
network.tickNetwork();
for (const choice of ["cancel", "skip"]) {
  const batch = [];
  host.desktopNetwork = (r) => {
    batch.push(r);
    if (r.op === "pollNetwork" && batch.length === 2)
      return { ok: false, message: "Already exists" };
    return { ok: true, pending: r.op === "download", locations: [] };
  };
  network.downloadFiles(sample.slice(0, 2), "/sub");
  assert.match(network.serverProgress(), /Copying 1 of 2/);
  network.tickNetwork();
  assert.equal(s.dialog.value.kind, "serverFailure");
  assert.match(s.operations.value[0], /Failed · Already exists/);
  network.tickNetwork();
  assert.equal(batch.length, 2);
  if (choice === "cancel") s.closeDialog();
  network.skipServerFailure();
  assert.equal(s.dialog.value.kind, "");
  if (choice === "cancel") assert.equal(batch.length, 2);
  else {
    assert.equal(batch[2].uri, sample[1].uri);
    assert.equal(batch[2].directory, "/sub");
    network.tickNetwork();
    assert.match(s.operations.value[0], /Saved B to \/sub/);
  }
  assert.equal(network.serverProgress(), "");
}
for (const choice of ["skip", "merge", "replace"]) {
  const seen = [];
  host.desktopNetwork = (r) => {
    seen.push({ ...r });
    if (r.replace || r.merge) return { ok: true, pending: false, locations: [] };
    const folder = r.uri === childFolder.uri;
    return { ok: false, error: "exists", replaceable: !folder, mergeable: folder, message: "Exists" };
  };
  const selected = choice === "merge" ? [childFolder, childFolder, sample[0]] : [sample[0], sample[1], childFolder];
  network.downloadFiles(selected, "/sub");
  network.repeatServerChoice(choice);
  if (choice === "skip") {
    assert.equal(seen.length, 3);
    assert.equal(s.dialog.value.kind, "");
  } else {
    network.tickNetwork();
    network.tickNetwork();
    assert.equal(seen.length, 5);
    assert.equal(seen[1][choice], true);
    assert.equal(seen[3][choice], true);
    assert.equal(seen[4][choice], undefined);
    assert.equal(s.dialog.value.kind, "serverFailure");
    network.skipServerFailure();
  }
}
const mergeAttempts = [];
host.desktopNetwork = (request) => {
  mergeAttempts.push({ ...request });
  return mergeAttempts.length === 1
    ? { ok: false, error: "exists", mergeable: true, message: "Folder exists" }
    : { ok: true, pending: false, locations: [] };
};
network.downloadFiles([childFolder], "/sub");
assert.equal(s.dialog.value.mergeable, true);
network.repeatServerChoice("merge", false);
assert.deepEqual(mergeAttempts[1], { ...mergeAttempts[0], merge: true, interactive: true });
network.tickNetwork();
for (const choice of ["skip", "cancel", "keep", "replace"]) {
  const commands = [];
  host.desktopNetwork = (request) => {
    commands.push({ ...request });
    if (request.op === "download" && !request.merge)
      return { ok:false, error:"exists", mergeable:true, message:"Folder exists" };
    if (request.op === "cancelNetwork") return { ok:false, error:"cancelled" };
    if (request.decision) return {ok:true, pending:false, skipped:choice==="skip" ? 1 : 0};
    return {ok:true, pending:true, collision:{id:17, uri:remote+"Folder/one%20file.txt", replaceable:choice!=="skip"}};
  };
  network.downloadFiles([childFolder], "/sub");
  network.repeatServerChoice("merge", false);
  network.tickNetwork();
  assert.equal(s.dialog.value.nestedConflict, 17);
  assert.equal(s.promptValue.value, "one file copy.txt");
  network.tickNetwork();
  assert.equal(commands.length, 3);
  if (choice === "cancel") s.closeDialog();
  if (choice === "skip") {
    network.repeatServerChoice("replace",false);
    assert.equal(s.dialog.value.nestedConflict, 17);
    network.skipServerFailure();
  }
  if (choice === "keep") {
    s.promptValue.value = "../outside";
    network.renameServerTransfer();
    assert.equal(s.dialog.value.nestedConflict, 17);
    s.promptValue.value = "safe.txt";
    network.renameServerTransfer();
  }
  if (choice === "replace") network.repeatServerChoice("replace", false);
  network.tickNetwork();
  assert.equal(commands.length,4);
  if (choice === "cancel") assert.equal(commands[3].op, "cancelNetwork");
  else {
    assert.equal(commands[3].decision.id,17);
    assert.equal(commands[3].decision.action,choice);
    if (choice === "keep") assert.equal(commands[3].decision.name,"safe.txt");
    if (choice === "skip") assert.match(s.operations.value[0], /Skipped: 1/);
  }
  assert.equal(network.serverProgress(), "");
}
const replacements = [];
host.desktopNetwork = (request) => {
  replacements.push({...request});
  return replacements.length === 1
    ? { ok: false, error: "exists", replaceable: true, message: "File exists" }
    : { ok: true, pending: false, locations: [] };
};
network.downloadFiles([sample[0]], "/sub");
assert.equal(s.dialog.value.replaceable, true);
network.repeatServerChoice("replace", false);
assert.deepEqual(replacements[1], {...replacements[0], replace: true});
network.tickNetwork();
const attempts = [];
host.desktopNetwork = (request) => {
  attempts.push({ ...request });
  if (attempts.length === 1) return { ok: false, error: "exists", message: "File exists" };
  return { ok: true, pending: false, locations: [] };
};
s.verifyServerCopies.value = true;
network.downloadFiles([{...sample[0], uri: remote + "A%20B.txt"}], "/sub");
s.verifyServerCopies.value = false;
assert.equal(s.promptValue.value, "A B copy.txt");
network.repeatServerChoice("merge", false);
network.repeatServerChoice("replace", false);
assert.equal(attempts.length, 1);
s.promptValue.value = "../outside";
network.renameServerTransfer();
assert.equal(attempts.length, 1);
s.promptValue.value = "Alternate.txt";
network.renameServerTransfer();
network.tickNetwork();
assert.deepEqual(attempts[1], {...attempts[0], name: "Alternate.txt", merge: undefined});
assert.equal(attempts[1].verify, true);
assert.equal(attempts.length, 2);
assert.match(s.operations.value[0], /Alternate.txt/);
const mounted = load("./server-preview.c");
const savedRequest = host.desktopRequest;
const previewCalls = [];
host.desktopRequest = (r) => { previewCalls.push(r.op, r.image); return { ok: true }; };
host.desktopNetwork = (r) => {
  previewCalls.push(r.op);
  if (r.op === "previewImage") return { ok: true, pending: false, image: 7, sourceWidth: 768, sourceHeight: 192 };
  return { ok: true, pending: r.op === "previewText", text: "hello" };
};
const documentItem = { name: "test.txt", file: true, uri: remote + "test.txt", size: 5 };
mounted.tickPreview(documentItem, false, true);
assert.equal(mounted.previewPending(), true);
mounted.tickPreview({ ...documentItem, name: "image.png", uri: remote + "image.png" }, true, true);
assert.equal(mounted.previewSignal().value.dimensions, "768 × 192 px");
mounted.tickPreview(undefined, false, true);
assert.deepEqual(previewCalls, ["previewText", "cancelNetwork", "previewImage", "release", 7]);
mounted.tickPreview(documentItem, false, true);
mounted.tickPreview(documentItem, false, false);
assert.equal(mounted.previewSignal().value.text, "hello");
mounted.tickPreview({ ...documentItem, size: 65537 }, true, true);
assert.match(mounted.previewSignal().value.error, /size limit/);
assert.equal(previewCalls.length, 7);
mounted.cancelPreview();
const photo = { ...documentItem, name: "photo.png", uri: remote + "photo.png" };
previewCalls.length = 0;
mounted.tickServerItems([photo], false);
assert.deepEqual(previewCalls, []);
mounted.tickServerItems([photo], true);
mounted.tickServerItems([photo], true);
assert.equal(mounted.serverThumbnail(photo), 7);
assert.equal(mounted.serverDimensions(photo), "768 × 192 px");
assert.equal(mounted.serverDimensions({ ...photo, revision: "updated" }), "");
mounted.tickServerItems([], true);
assert.equal(mounted.serverDimensions(photo), "");
assert.deepEqual(previewCalls, ["previewImage", "release", 7]);
host.desktopNetwork = (request) => {
  previewCalls.push(request.op);
  return { ok: true, pending: true };
};
mounted.tickServerItems([photo], true);
mounted.tickPreview(documentItem, true, true);
assert.deepEqual(previewCalls.slice(-2), ["previewImage", "cancelNetwork"]);
assert.equal(mounted.previewPending(), false);
const counted = { name: "folder", uri: remote + "folder/" };
host.desktopNetwork = (r) => r.op === "browseMounted" ? {ok:true,pending:true,locations:[photo,documentItem]} : {ok:true,pending:false,locations:[photo]};
mounted.tickServerItems([counted],true);
assert.equal(mounted.serverCount(counted), "");
mounted.tickServerItems([counted],true);
assert.equal(mounted.serverCount(counted), "3 items");
mounted.tickServerItems([],true);
assert.equal(mounted.serverCount(counted), "");
host.desktopRequest = savedRequest;
host.desktopNetwork = normalNetwork;
network.openRemoteTab(childFolder, remote);
assert.notEqual(s.currentTab().id, previousTab);
assert.equal(s.currentTab().cwd, childFolder.uri);
assert.equal(s.virtualName(childFolder.uri), childFolder.name);
s.goUp();
assert.equal(s.currentTab().cwd, remote);
s.closeTab();
assert.equal(s.currentTab().id, previousTab);

const mounts = [
  { uri: "smb://files/", name: "Server" },
  { uri: "smb://files/Team/", name: "Team share" }
];
assert.deepEqual(uris.mountedTrail("smb://files/Team/A%20B/Notes/", mounts), [
  { uri: "smb://files/Team/", name: "Team share" },
  { uri: "smb://files/Team/A%20B", name: "A B" },
  { uri: "smb://files/Team/A%20B/Notes/", name: "Notes" }
]);
assert.deepEqual(uris.mountedTrail("smb://files/Teamsters/", [mounts[1]]), []);
assert.deepEqual(uris.mountedTrail("smb://files/Team/%2e%2e/Private", mounts), []);
assert.deepEqual(uris.mountedTrail("dav://other/root", mounts), []);

// Exercise the import action and persisted data as well as parsing GTK text.
let writtenMarks;
host.writeData = (_, key, value) => {
  if (key === "bookmarks") writtenMarks = JSON.parse(value);
};
host.filesystem = ({ action, path }) => {
  assert.equal(action, "text");
  assert.ok(path.endsWith("/gtk-3.0/bookmarks"));
  return {
    ok: true,
    text: "dav://files/Team%20space/ Shared folder\ndav://files/Team%20space/ Duplicate\nfile:///a/../b/ Local folder\nsftp://a:pw@host/ Skip\n"
  };
};
s.importBookmarks();
s.importBookmarks();
assert.deepEqual(writtenMarks, {
  hidden: [],
  items: ["dav://files/Team%20space/", "/b"],
  labels: { "dav://files/Team%20space/": "Shared folder", "/b": "Local folder" }
});

s.toggleBookmark("/b");
s.moveBookmark(1, -1);
assert.deepEqual(writtenMarks.hidden, ["/b"]);
s.removeBookmark(0);
assert.deepEqual(writtenMarks.hidden, []);

// A mounted search must never pass server URIs to local directory functions.
host.desktopCapabilities = () => ({ network: true });
host.filesystem = () => assert.fail("local filesystem during server search");
const browsed = [];
let pendingUri = "";
let cancelledSearches = 0;
const deepFolder = { name: "Deep", uri: childFolder.uri + "Deep/", browse: true };
const textAt = (parent) => ({
  name: "CAFÉ-Straße.txt",
  uri: parent + "1.txt",
  revision: "original",
  file: true,
  size: 12
});
const contents = {
  [remote]: [
    childFolder,
    textAt(remote),
    { name: ".hidden", browse: true, uri: remote + ".hidden/" },
    { name: "Private", browse: true, uri: remote + "Private/" }
  ],
  [childFolder.uri]: [
    textAt(childFolder.uri),
    deepFolder,
    { name: "shortcut", link: true, linkTarget: "../Folder", uri: childFolder.uri + "shortcut", browse: false },
    { name: "cycle", browse: true, uri: remote }
  ],
  [deepFolder.uri]: []
};
host.desktopNetwork = (r) => {
  if (r.op === "cancelNetwork") {
    cancelledSearches++;
    pendingUri = "";
    return { ok: true, pending: false };
  }
  if (r.op === "browseMounted") {
    assert.equal(pendingUri, "");
    browsed.push(r.uri);
    pendingUri = r.uri;
    assert.equal(r.pageSize, 512);
    return { ok: true, pending: true, locations: contents[r.uri]?.slice(0, 2) || [] };
  }
  assert.equal(r.op, "pollNetwork");
  assert.ok(pendingUri);
  const locations = contents[pendingUri]?.slice(2);
  pendingUri = "";
  return locations ? { ok: true, locations } : { ok: false, message: "Denied" };
};
s.visitMounted(remote, "Test");
s.currentTab().showHidden = false;
s.includeSubfolders.value = true;
s.matchAccents.value = false;
s.matchCase.value = false;
s.openPrompt("search", "");
assert.equal(s.dialog.value.kind, "search");
s.commitPrompt("cafe-strasse.*");
function finishRemoteSearch() {
  for (let i = 0; i < 12; i++) {
    s.tickTab(s.currentTab(), i);
    network.tickNetwork();
  }
  return network.networkRows(0, s.currentTab());
}
assert.equal(finishRemoteSearch().length, 2);
assert.deepEqual(browsed, [
  remote,
  childFolder.uri,
  remote + "Private/",
  deepFolder.uri
]);
assert.match(s.currentTab().search.remote.message, /Denied/);
assert.match(network.mountedListingMessage(0), /2 files in search results.*24 bytes/);
network.markLocations(network.networkRows(0, s.currentTab()), "row", 0);
assert.match(network.mountedListingMessage(0), /1 selected.*CAFÉ-Straße.txt.*Text document.*12 bytes/);
s.toggleStatusField(0);
assert.doesNotMatch(network.mountedListingMessage(0), /CAFÉ/);
s.toggleStatusField(0);
network.markLocations(network.networkRows(0, s.currentTab()), "all");
assert.match(network.mountedListingMessage(0), /2 selected.*2 files.*24 bytes/);
const additional = { name: "unknown.txt", file: true, uri: remote + "extra" };
s.currentTab().search.remote.locations.push(additional);
network.markLocations(network.networkRows(0, s.currentTab()), "all");
assert.doesNotMatch(network.mountedListingMessage(0), /bytes/);
s.currentTab().search.remote.locations.pop();
assert.match(network.mountedListingMessage(0), /2 selected.*24 bytes/);
// Selection flags are per prompt, including on a mounted search result page.
for (const [patternCase, patternAccents, expected] of [
  [true, false, 0], [false, true, 0], [false, false, 2]
]) {
  s.openPrompt("pattern", "cafe-*.txt");
  assert.equal(s.dialog.value.patternCase, undefined);
  assert.equal(s.dialog.value.patternAccents, undefined);
  s.dialog.value = { ...s.dialog.value, patternCase, patternAccents };
  assert.equal(network.submitRemotePrompt(0), true);
  assert.equal(Object.keys(s.currentTab().remote.selected).length, expected);
  assert.equal(s.matchAccents.value, false);
  assert.equal(s.matchCase.value, false);
}
network.remoteCommand(0, "selectAll");
network.remoteCommand(0, "properties");
assert.match(s.dialog.value.lines.join(" "), /24 bytes/);
assert.ok(s.dialog.value.lines.includes("Location: Multiple folders"));
assert.deepEqual(s.dialog.value.names.slice().sort(), [
  textAt(remote).uri, textAt(childFolder.uri).uri
].sort());
const unknownSize = s.currentTab().search.remote.locations[0];
assert.ok(!s.dialog.value.lines.some(line => line.startsWith("Size on disk:")));
unknownSize.allocatedSize = 0;
s.currentTab().search.remote.locations[1].allocatedSize = 4096;
unknownSize.size = 16777204;
network.remoteCommand(0, "properties");
assert.ok(s.dialog.value.lines.includes("Size: 16.8 MB (16,777,216 bytes)"));
assert.ok(s.dialog.value.lines.includes("Size on disk: 4.1 kB (4,096 bytes)"));
delete unknownSize.size;
network.remoteCommand(0, "properties");
assert.ok(s.dialog.value.lines.includes("Partial size: 12 bytes"));
assert.ok(!s.dialog.value.lines.some(line => line.startsWith("Size on disk:")));
assert.ok(s.dialog.value.lines.includes("Unavailable folders or file sizes: 1"));
unknownSize.size = 12;
delete unknownSize.allocatedSize;
delete s.currentTab().search.remote.locations[1].allocatedSize;
s.closeDialog();
s.toggleSearchSubfolders();
assert.equal(s.includeSubfolders.value, true);
s.runSearch("*.txt");
s.toggleSearchSubfolders();
assert.deepEqual(finishRemoteSearch(), [textAt(remote)]);
s.runSearch("unused", true);
network.tickNetwork();
network.stopRemoteSearch();
assert.equal(finishRemoteSearch().length, 0);
assert.equal(cancelledSearches, 1);
assert.equal(browsed.length, 6);
s.runSearch("old", true);
network.tickNetwork();
s.runSearch("Deep", true);
assert.deepEqual(finishRemoteSearch(), [deepFolder]);
assert.equal(cancelledSearches, 2);
network.openLocation(deepFolder);
s.goUp();
assert.equal(s.currentTab().cwd, childFolder.uri);
network.tickNetwork();
navWindow.tickPanes(0);
assert.equal(s.currentTab().remote, undefined);
network.tickNetwork();
navWindow.tickPanes(0);
assert.equal(s.currentTab().remote.focus, deepFolder.uri);
assert.deepEqual(network.selectedLocations(s.currentTab(), contents[childFolder.uri]), [deepFolder]);
s.goUp();
assert.equal(s.currentTab().cwd, remote);
network.tickNetwork();
network.markLocations(contents[remote], "row", 1);
network.tickNetwork();
navWindow.tickPanes(0);
assert.equal(s.currentTab().remote.focus, textAt(remote).uri);
s.runSearch("*.txt", true);
const remoteMatches = finishRemoteSearch();
network.markLocations(
  remoteMatches,
  "row",
  remoteMatches.findIndex((item) => item.uri === textAt(childFolder.uri).uri)
);
network.remoteCommand(0, "parent");
assert.equal(s.currentTab().cwd, childFolder.uri);
assert.equal(s.currentTab().searching, false);
let revealed = "";
host.focus = (id) => {
  revealed = id;
};
network.tickNetwork();
network.tickNetwork();
for (const sortMode of ["modified", "accessed", "created", "changed"]) {
  const locations = [
    { name: "A", uri: remote + "A", file: true, [sortMode]: 20 },
    { name: "B", uri: remote + "B", file: true, [sortMode]: 10 }
  ];
  const tab = { ...s.currentTab(), sortMode, sortReverse: false };
  assert.equal(network.networkRows(0, tab, { locations })[0].name, "B");
}
const byLocation = network.networkRows(0, { ...s.currentTab(), sortMode: "location", sortReverse: false }, {
  locations: [
    { name: "A", uri: remote + "Z/A/", browse: true },
    { name: "B", uri: remote + "A/B/", browse: true }
  ]
});
assert.equal(byLocation[0].name, "B");
const siblings = network.networkRows(
  0,
  s.currentTab(),
  network.networkListing(childFolder.uri)
);
assert.deepEqual(network.selectedLocations(s.currentTab(), siblings), [
  textAt(childFolder.uri)
]);
assert.equal(revealed, "network-item-0-" + siblings.findIndex((item) => item.file));
const shortcut = siblings.find(item => item.link);
network.markLocations(siblings, "row", siblings.indexOf(shortcut));
network.remoteCommand(0, "properties");
assert.ok(s.dialog.value.lines.includes("Target: ../Folder"));
assert.equal(s.currentTab().cwd, childFolder.uri);
s.closeDialog();
network.markLocations(siblings,"all");
network.remoteCommand(0,"properties");
assert.ok(s.dialog.value.names.some(name => name.endsWith("shortcut → ../Folder")));
network.tickNetwork();
assert.ok(pendingUri);
s.propertyPage(1);
for(let i=0;i<16;i++)network.tickNetwork();
assert.equal(s.dialog.value.index, 1);
assert.ok(s.dialog.value.lines.includes("Partial size: 24 bytes"));
assert.ok(s.dialog.value.lines.includes("Files: 2"));
assert.ok(s.dialog.value.lines.includes("Symbolic links: 1"));
s.closeDialog();
network.remoteCommand(0,"properties");
network.tickNetwork();
assert.ok(pendingUri);
s.closeDialog();
network.remoteCommand(0,"properties");
assert.equal(pendingUri, "");
network.tickNetwork();
assert.ok(pendingUri);
s.closeDialog();
network.tickNetwork();
assert.equal(pendingUri,"");
assert.equal(s.dialog.value.kind,"");
network.markLocations(siblings,"row",siblings.findIndex(item=>item.file));
const changes = [];
host.desktopNetwork = (r) => {
  changes.push(r);
  return { ok: true, pending: r.op !== "pollNetwork", locations: [] };
};
network.deleteRemoteItems([textAt(childFolder.uri), { ...textAt(remote), revision: undefined }]);
assert.match(s.error.value, /Refresh the server folder/);
assert.equal(changes.length, 0);
network.remoteName({ ...textAt(remote), revision: undefined });
s.promptValue.value = "renamed";
network.submitRemotePrompt(0);
assert.match(s.dialog.value.note, /Refresh the server folder/);
assert.equal(changes.length, 0);
s.closeDialog();
const templateFs = host.filesystem;
host.filesystem = ({action}) => action === "stat"
  ? { ok: true, entry: { ...file("note.md"), revision:"changed" } }
  : { ok: true, entries: tree["/Templates"] };
s.chooseTemplate();
s.nameDocument(0);
s.promptValue.value = "../bad";
network.submitRemotePrompt(0);
assert.equal(s.dialog.value.kind,"document");
s.promptValue.value = "Report.md";
network.discovery.value = s.currentTab().cwd;
network.submitRemotePrompt(0);
assert.equal(network.serverQueue.value.length, 1);
network.discovery.value = "";
network.tickNetwork();
assert.match(s.error.value, /Template changed/);
assert.equal(changes.length, 0);
s.error.value = "";
host.filesystem = templateFs;
assert.equal(network.remoteCommand(0, "moveToTrash"), true);
assert.equal(s.dialog.value.kind, "");
network.remoteCommand(0, "trash");
assert.equal(s.dialog.value.toTrash, false);
s.closeDialog();
const trashable = siblings.find(item => item.file);
trashable.canTrash = true;
assert.equal(network.remoteTrashAvailable(0), true);
network.remoteCommand(0, "moveToTrash");
assert.equal(s.dialog.value.toTrash, true);
s.closeDialog();
network.remoteCommand(0, "trash");
assert.equal(s.dialog.value.toTrash, true);
const toTrash = s.dialog.value.remoteItems;
s.closeDialog();
network.remoteCommand(0, "delete");
assert.equal(s.dialog.value.toTrash, false);
assert.equal(s.dialog.value.kind, "delete");
assert.equal(changes.length, 0);
s.closeDialog();
assert.equal(changes.length, 0);
network.transferRemote(0, remote, false);
network.tickNetwork();
network.transferRemote(0, remote, true);
network.tickNetwork();
network.remoteCommand(0, "delete");
const snapshot = s.dialog.value.remoteItems;
s.closeDialog();
network.markLocations(siblings, "all");
assert.equal(network.remoteTrashAvailable(0), false);
network.deleteRemoteItems(toTrash, true);
network.tickNetwork();
network.deleteRemoteItems(snapshot);
network.tickNetwork();
assert.deepEqual(
  changes.filter((r) => r.op !== "pollNetwork"),
  [
    { op: "copyRemote", expected: "original", uri: textAt(childFolder.uri).uri, destination: remote },
    { op: "moveRemote", expected: "original", uri: textAt(childFolder.uri).uri, destination: remote },
    { op: "trashRemote", expected: "original", uri: textAt(childFolder.uri).uri },
    { op: "deleteRemote", expected: "original", uri: textAt(childFolder.uri).uri }
  ]
);
for (let i = 0; i < 8; i++) network.tickNetwork(remote);
assert.deepEqual(
  changes.filter((r) => r.op === "browseMounted").map((r) => r.uri),
  [childFolder.uri, remote]
);
const many = Array.from({ length: 16400 }, (_, i) => ({
  name: "file" + i, uri: childFolder.uri + i, file: true
}));
let offset = 0;
host.desktopNetwork = (r) => {
  if (!offset) assert.equal(r.pageSize, 512);
  const locations = many.slice(offset, offset + 512);
  offset += locations.length;
  return { ok: true, pending: offset < many.length, locations };
};
s.networkRevision.value++;
for (let i = 0; i < 35; i++) network.tickNetwork();
assert.equal(network.networkListing(childFolder.uri).locations.length, many.length);
assert.ok(network.networkListing(childFolder.uri).locations.every((item, i) => item === many[i]));
let selection;
host.writeLocations = (paths, action) => {
  selection = { ok: true, paths, action };
  return { ok: true };
};
host.readLocations = () => selection;
s.runSearch("*.txt", false);
host.desktopNetwork = (r) => ({ ok: true, locations: [textAt(childFolder.uri)] });
finishRemoteSearch();
network.remoteCommand(0, "selectAll");
network.remoteCommand(0, "cut");
assert.deepEqual(selection, {
  ok: true,
  paths: [textAt(childFolder.uri).uri],
  action: "cut"
});
host.desktopNetwork = (r) => {
  changes.push(r);
  return { ok: true, pending: true };
};
host.desktopCapabilities = () => ({network: true, handlers: true, choose: true});
host.desktopHandlers = (r) => {
  assert.deepEqual(r, { op: "handlers", uri: textAt(childFolder.uri).uri });
  return { ok: true, defaultHandler: "", handlers: [{ name: "Editor", id: "editor.desktop" }] };
};
network.remoteMenu(0, 10, 10, -1);
assert.equal(s.context.value.applications.remote.uri, textAt(childFolder.uri).uri);
assert.equal(s.context.value.applications.alternatives[0].id, "editor.desktop");
s.closeContextMenu();
const offers = [];
host.chooseHandler = ({ offerDefault, ...r }) => {
  offers.push(offerDefault);
  assert.deepEqual(r, { op: "choose", uri: textAt(childFolder.uri).uri });
  return { ok: true, handler: { id: "editor.desktop", name: "Editor" } };
};
host.desktopHandlers = (r) => {
  assert.deepEqual(r, { op: "handlers", uri: textAt(childFolder.uri).uri });
  return { ok: true, mime: "text/plain", defaultHandler: "viewer.desktop",
    handlers: [{ name: "Viewer", id: "viewer.desktop" }] };
};
network.remoteCommand(0, "properties");
assert.ok(s.dialog.value.lines.includes("MIME type by name: text/plain"));
assert.ok(s.dialog.value.lines.includes("Opens with: Viewer"));
const inspectedRemote = s.dialog.value.remoteItems;
s.closeDialog();
const beforeDefault = host.desktopRequest;
const associations = [];
host.desktopRequest = (r) => { associations.push(r); return {ok:true}; };
network.remoteCommand(0, "defaultApp");
assert.deepEqual(offers, [false]);
assert.match(s.dialog.value.title, /local and server/);
s.closeDialog();
s.confirmDefault();
assert.equal(associations.length, 0);
network.chooseRemoteApplication(inspectedRemote, true);
s.confirmDefault();
assert.deepEqual(associations, [{op:"setDefault", uri:textAt(childFolder.uri).uri, handler:"editor.desktop"}]);
host.desktopRequest = beforeDefault;
network.remoteCommand(0, "openWith");
assert.deepEqual(changes.at(-1), {
  op: "openRemote", uri: textAt(childFolder.uri).uri, handler: "editor.desktop"
});
network.stopDiscovery();
const beforeCancel = changes.length;
host.chooseHandler = () => ({ ok: false, error: "cancelled" });
network.remoteCommand(0, "openWith");
assert.equal(changes.length, beforeCancel);
network.pasteHere("/sub");
assert.deepEqual(changes.at(-1), {
  op: "moveToLocal",
  expected: "original",
  uri: textAt(childFolder.uri).uri,
  directory: "/sub"
});
network.stopDiscovery();
network.pasteHere(remote);
assert.equal(changes.at(-1).op, "moveRemote");
assert.equal(network.canPauseServer(), false);
network.stopDiscovery();
const beforeMoveMerge = host.desktopNetwork;
host.desktopNetwork = (request) => {
  changes.push({ ...request });
  return request.merge ? { ok: true, pending: true } :
    { ok: false, error: "exists", mergeable: true, message: "Folder exists" };
};
network.pasteHere(remote);
network.repeatServerChoice("merge", false);
assert.equal(changes.at(-1).op, "moveRemote");
assert.equal(changes.at(-1).interactive, true);
assert.equal(changes.at(-1).expected, "original");
assert.equal(network.canPauseServer(), true);
const stoppedItem = { uri: changes.at(-1).uri, revision: "receipt", token: "partial" };
const replayed = [];
host.desktopNetwork = (r) => {
  replayed.push(r);
  if (r.op === "cancelNetwork") return { ok: true, pending: true, locations: [] };
  if (r.op === "pollNetwork")
    return { ok: false, error: "cancelled", message: "Stopped", changes: [stoppedItem] };
  assert.equal(r.op, "restoreMove");
  return {
    ok: true,
    pending: false,
    locations: [],
    changes: [{ ...stoppedItem, token: "reverse" }]
  };
};
network.stopDiscovery();
network.stopDiscovery();
assert.equal(s.serverHistoryPending.value, true);
assert.equal(network.canPauseServer(), false);
network.tickNetwork();
assert.equal(s.serverHistoryPending.value, false);
assert.equal(s.undoLabel.value, "Undo Move (1 item)");
s.undo();
network.tickNetwork();
assert.equal(s.redoLabel.value, "Redo Move (1 item)");
s.redo();
network.tickNetwork();
assert.equal(s.undoLabel.value, "Undo Move (1 item)");
assert.deepEqual(replayed, [
  { op: "cancelNetwork" },
  { op: "pollNetwork" },
  { op: "restoreMove", uri: stoppedItem.uri, token: "partial" },
  { op: "restoreMove", uri: stoppedItem.uri, token: "reverse" }
]);
host.desktopNetwork = beforeMoveMerge;
selection = { ok: true, paths: ["/sub/file"], action: "cut" };
network.pasteHere(remote);
assert.deepEqual(changes.at(-1), {
  op: "moveToServer",
  uri: remote,
  source: "/sub/file"
});
network.stopDiscovery();
network.remoteCommand(0, "copy");
network.pasteHere("/sub");
assert.deepEqual(changes.at(-1), {
  op: "download",
  expected: "original",
  uri: textAt(childFolder.uri).uri,
  directory: "/sub"
});
network.stopDiscovery();
host.desktopCapabilities = () => ({
  newWindow: true,
  network: true,
  recent: true,
  devices: true
});
const openedLocations = [];
host.desktopRequest = (r) => {
  openedLocations.push(r);
  return { ok: true };
};
navWindow.newWindow(false);
assert.deepEqual(openedLocations.pop(), { op: "newWindow", uri: childFolder.uri });
s.openFolderBatch([remote, s.NETWORK, s.RECENT, s.COMPUTER], true);
assert.deepEqual(
  openedLocations.map((r) => r.uri),
  [remote, s.NETWORK, s.RECENT, s.COMPUTER]
);
s.openFolderBatch([remote, "dav://user:secret@test/"], true);
assert.equal(openedLocations.length, 4);
const documents = Array.from({ length: 6 }, (_, i) => ({
  ...sample[0],
  uri: remote + i + ".txt"
}));
const sent = [];
host.desktopNetwork = (r) => {
  sent.push(r);
  return { ok: true, pending: r.op === "openRemote", locations: [] };
};
network.openServerItems(documents, false, "viewer.desktop");
assert.equal(s.dialog.value.kind, "openMany");
assert.equal(sent.length, 0);
const pendingDocuments = s.dialog.value.remoteItems;
const pendingHandler = s.dialog.value.value;
assert.equal(pendingHandler, "viewer.desktop");
s.closeDialog();
network.openServerItems(pendingDocuments, true, pendingHandler);
for (const item of documents) network.tickNetwork();
for (const r of sent) if (r.op === "openRemote") assert.equal(r.handler, pendingHandler);
assert.deepEqual(
  sent.filter((r) => r.op === "openRemote").map((r) => r.uri),
  documents.map((item) => item.uri)
);
// Count documents and folders together. Cancelling must not open either kind.
const mixed = [documents[0], ...Array.from({ length: 6 }, (_, i) => ({
  name: "Folder" + i, uri: remote + "Folder" + i + "/", browse: true
}))];
const oldTabs = s.tabs.value.length;
const oldRequests = sent.length;
network.openServerItems(mixed);
assert.equal(s.dialog.value.kind, "openMany");
assert.equal(s.dialog.value.remoteItems.length, 7);
s.closeDialog();
assert.equal(s.tabs.value.length, oldTabs);
assert.equal(sent.length, oldRequests);
network.openServerItems(mixed, true);
assert.equal(s.dialog.value.kind, "");
assert.equal(sent.at(-1).uri, documents[0].uri);
assert.deepEqual(s.tabs.value.slice(oldTabs).map(tab => tab.cwd), mixed.slice(1).map(item => item.uri));
network.tickNetwork();
while (s.tabs.value.length > oldTabs) s.closeTab();
host.filesystem = originalFilesystem;
s.navigateTracked("/");
navWindow.requestSplit();
navWindow.activatePane(1);
s.newTab("/sub");
const sideTab = s.currentTab();
s.newTab("/");
s.selectTab(1);
navWindow.activatePane(0);
const workingTab = s.currentTab();
navWindow.closeTabAt(1, 0);
assert.equal(navWindow.activePane.value, 0);
assert.equal(s.currentTab(), workingTab);
assert.equal(navWindow.paneTab(1), sideTab);
assert.equal(navWindow.paneActive(1), 0);
navWindow.activatePane(1);
s.moveTab(1);
navWindow.activatePane(0);
navWindow.requestSplit();
assert.equal(s.dialog.value.kind, "closePane");
s.closeDialog();
assert.equal(navWindow.paneTabs(1).length, 2);
navWindow.requestSplit();
navWindow.confirmClosePane();
assert.equal(navWindow.split.value, false);
s.reopenTab();
assert.equal(s.currentTab().cwd, "/sub");
s.reopenTab();
assert.equal(s.currentTab().cwd, "/");
host.filesystem = () => ({ ok: true, trash: true });
host.fileCapabilities = () => ({ read: true, write: true });
host.writeData = () => {};
load("./binding-state.c").saveBindings({ F2: "F7", F3: "" });
load("./help.c").openHelp();
assert.ok(s.dialog.value.lines.includes("Rename   F7"));
assert.ok(s.dialog.value.lines.includes("Split view   Unassigned"));
s.closeDialog();
assert.deepEqual(s.breadcrumbPaths("/one/two/"), ["/", "/one", "/one/two"]);
assert.deepEqual(s.breadcrumbPaths(s.RECENT), []);
s.mountedParents["dav://shared/"] = s.NETWORK;
s.mountedParents["dav://shared/parent/"] = "dav://shared/";
assert.deepEqual(s.breadcrumbPaths("dav://shared/parent/"), [s.NETWORK, "dav://shared/", "dav://shared/parent/"]);
const art = load("./artwork");
const released = [];
host.desktopCapabilities = () => ({ thumbnails: true });
host.desktopArtwork = ({size}) => ({ok:true, image:size});
host.desktopRequest = ({image}) => released.push(image);
art.requestArtwork("/small.png", "a", 56, true);
art.tickArtwork();
art.requestArtwork("/large.png", "b", 1024, true);
art.tickArtwork();
assert.equal(art.artwork("/large.png", "b", 1024, true).image, 512);
art.tickArtwork();
assert.deepEqual(released, []);
art.tickArtwork();
assert.deepEqual(released, [512]);
assert.equal(art.artwork("/small.png", "a", 56, true).image, 56);
assert.equal(art.artwork("/large.png", "b", 1024, true), undefined);
// Image dimensions use the original dimensions, even when no thumbnail is
// displayed. Retain only the measurements, and respect the local read limit.
const savedTab = s.currentTab();
const priorThumbs = modelSearch.thumbnails.value;
const picture = { ...file("image.png"), size: 4096 };
const imageTab = { ...savedTab, cwd: "/", entries: [picture], selected: [true], focus: 0 };
s.tabs.value[s.active.value] = imageTab;
modelSearch.thumbnails.value = false;
const decoded = [];
host.desktopArtwork = r => {
  decoded.push(r.path);
  return { ok: true, image: 77, sourceWidth: 714, sourceHeight: 283 };
};
assert.equal(s.statusFields.value[8], false);
assert.equal(art.imageDimensions(), "");
art.tickArtwork();
assert.equal(art.imageDimensions(), " · 714 × 283");
art.tickArtwork();
assert.deepEqual(released, [512, 77]);
imageTab.selected = [false];
assert.equal(art.imageDimensions(), "");
imageTab.selected = [true];
imageTab.entries = [{ ...picture, link: true }];
assert.equal(art.imageDimensions(), "");
imageTab.entries = [{ ...picture, size: 33554433 }];
assert.equal(art.imageDimensions(), "");
art.tickArtwork();
assert.deepEqual(decoded, ["/image.png"]);
s.tabs.value[s.active.value] = savedTab;
modelSearch.thumbnails.value = priorThumbs;
// The window-group branch is disabled, so the three TSX dialogs stay closed.
for (const name of ["./preferences", "./marks", "./bulk.c"]) modules[name] = {};
const windowEvents = load("./windows.c");
const activeFolders = [];
host.viewport = () => ({ width: 960, height: 640, maximized: false });
host.desktopCapabilities = () => ({ windowGroup: false });
host.filesystem = () => ({ ok: true, path: "/home/.Trash/files" });
const trashPath = s.resolveTrash();
windowEvents.onDirectoryChanged(path => activeFolders.push(path));
windowEvents.tickWindows(0);
windowEvents.tickWindows(1);
for (const cwd of ["/home", s.RECENT, s.COMPUTER, s.NETWORK, "dav://shared/", trashPath,
                   trashPath + "/folder", "relative", "/home/docs"]) {
  s.currentTab().cwd = cwd;
  windowEvents.tickWindows(2);
}
windowEvents.tickWindows(150);
assert.deepEqual(activeFolders, ["/", "/home", "", "", "", "", "", "", "", "/home/docs"]);
const layouts = [];
windowEvents.onLocalTabsChanged((...layout) => layouts.push(layout));
const originalOpen = host.openDirectory;
host.openDirectory = path => ({ ...originalOpen(path), error: path === "/gone" ? "Missing" : "" });
host.desktopRequest = () => assert.fail("Restoring tabs must not forward window requests");
const layout = [["/", "/sub", "/sub", "/Templates", "/"], 3, 2, 1, 32];
windowEvents.restoreLocalTabs(...layout);
assert.equal(navWindow.split.value, false);
host.argv = () => assert.fail("An embedded layout must take precedence over argv");
assert.equal(require("./startup-loader.js")(load, host).startExplorer(), true);
assert.equal(windowEvents.tickWindows(160), true);
assert.equal(windowEvents.tickWindows(161), false);
assert.deepEqual(layouts, [layout]);
assert.equal(navWindow.activePane.value, 1);
assert.equal(s.currentTab().cwd, "/Templates");
assert.notEqual(navWindow.paneTabs(0)[1].id, navWindow.paneTabs(1)[0].id);
const disposed = navWindow.paneTabs(0)[0].directory;
navWindow.closeTabAt(0, 0);
windowEvents.tickWindows(162);
assert.equal(disposed.closed, true);
assert.deepEqual(layouts.at(-1), [["/sub", "/sub", "/Templates", "/"], 2, 1, 0, 32]);
navWindow.activatePane(0);
s.navigateTracked("/Templates");
windowEvents.tickWindows(163);
assert.deepEqual(layouts.at(-1), [["/Templates", "/sub", "/Templates", "/"], 0, 1, 2, 32]);
navWindow.splitRatio.value = 61;
windowEvents.tickWindows(164);
assert.equal(layouts.at(-1)[4], 61);
s.navigateTracked(s.COMPUTER);
windowEvents.tickWindows(165);
assert.deepEqual(layouts.at(-1), [["/sub", "/Templates", "/"], 1, 0, 0, 61]);
const oldRight = navWindow.paneTabs(1)[2].directory;
windowEvents.restoreLocalTabs([s.NETWORK, trashPath, "relative", "/gone", "/sub", "/"], 5, 4, 0, 99);
windowEvents.tickWindows(166);
assert.deepEqual(layouts.at(-1), [["/sub", "/"], 1, 0, 0, 99]);
assert.equal(oldRight.closed, true);
assert.equal(navWindow.split.value, false);
windowEvents.restoreLocalTabs(["/gone", "dav://shared/", trashPath + "/child"], 0, 0, 0, 18);
windowEvents.tickWindows(167);
assert.equal(layouts.length, 6);
windowEvents.restoreLocalTabs(["/", "/sub", "/Templates"], 0, 1, 2, 1);
windowEvents.tickWindows(168);
assert.deepEqual(layouts.at(-1), [["/", "/sub", "/Templates"], 0, 1, 2, 1]);
navWindow.closeTabAt(1, 1);
windowEvents.tickWindows(169);
assert.deepEqual(layouts.at(-1), [["/", "/sub"], 0, 1, 1, 1]);
console.log("Explorer workflow checks passed");
