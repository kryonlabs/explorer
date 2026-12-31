const assert = require("node:assert/strict");
const providers = {};
const store = require("./store-loader.js")(providers);
const host = {};
for (const key of ["busy", "paused", "secondPaused", "context", "menuIndex", "editingLocation", "serverHistoryPending", "verifyCopies", "copyMode", "error", "status", "progress", "secondProgress", "undoLabel", "redoLabel", "revealPaths"]) host[key] = { value: false };
for (const key of ["queued", "operations", "tabs"]) host[key] = { value: [] };
const jobs = [], focus = [];
const job = () => ({ status: "running", inverse: [], results: [], committed: 0, completed: 0, total: 1, bytes: 0 });
Object.assign(host, {
  undoLimit: { value: 64 }, dialog: { value: store.makeDialog("") },
  startFileJob(tasks) { const next = { ...job(), tasks }; jobs.push(next); return next; },
  reverseFileJob(previous) { return thisReverse(previous); },
  stepFileJob(j, n) { j.steps = n; }, formatSize: n => `${n} B`,
  directCopy: () => false, allowParallelCopy: () => true,
  filesystem: ({ path }) => path.startsWith("/source") ? { ok: true, entry: { revision: "r1" } } : { ok: false },
  focus: id => focus.push(id)
});
function thisReverse(previous) {
  return { ...job(), status: "done", inverse: previous.tasks, tasks: previous.inverse, committed: 1 };
}
Object.assign(host, { bookmarks: { value: ["/docs"] }, hiddenBookmarks: { value: [] },
  bookmarkLabels: { value: {} }, stringify: JSON.stringify, writeData: undefined });
store.bindStore(host);
let saved;
providers.writeData = (_, key, text) => { saved = JSON.parse(text); };
store.toggleBookmark("/docs");
assert.deepEqual(saved.hidden, ["/docs"]);
store.openDialog(store.makeDialog("rename"));
assert.deepEqual(focus, ["explorer-dialog-input"]);
store.closeDialog();
const copy = id => ({ action: "copy", path: `/source/${id}`, destination: `/dest/${id}` });
host.copyMode.value = 1;
host.verifyCopies.value = true;
store.startOperation([copy(1)], "Copy", false);
assert.equal(jobs[0].tasks[0].verify, true);
assert.equal(jobs[0].steps, 8);
store.prepareTransfer([copy(2)], false);
assert.equal(jobs[1].steps, 4);
store.prepareTransfer([copy(1)], false);
assert.equal(host.queued.value[0].tasks[0].expected, "r1");
store.pauseSecond();
Object.assign(jobs[0], { status: "done", inverse: [copy(1)], committed: 1 });
store.tickOperations();
assert.equal(host.paused.value, true);
assert.equal(host.undoLabel.value, "Undo Copy (1 item)");
store.togglePause();
jobs[1].status = "done";
store.tickOperations();
assert.equal(host.busy.value, false);
store.showOperations();
assert.equal(store.tickOperations(), false);
store.closeDialog();
assert.equal(store.tickOperations(), true);
assert.equal(jobs.length, 3);
assert.equal(jobs[2].tasks[0].expected, "r1");
jobs[2].status = "done";
store.tickOperations();
store.undo();
assert.equal(host.redoLabel.value, "Redo Copy (1 item)");
store.redo();
assert.equal(host.undoLabel.value, "Undo Copy (1 item)");
let calls = 0;
const download = { action: "Download", count: 2, downloads: ["/a"], server: () => { calls++; return false; } };
store.recordServerHistory("", download);
store.undo();
const stale = host.dialog.value.confirmDownloads;
store.closeDialog();
store.recordServerHistory("", { ...download });
stale();
assert.equal(calls, 0);
store.undo();
host.dialog.value.confirmDownloads();
assert.equal(calls, 1);
assert.equal(host.undoLabel.value, "Undo Download (2 items)");

// Late guest registry replies cannot replace another dialog or property page.
store.closeDialog();
const previous = host.dialog.value;
const apps = { mime: "text/plain", handlers: [{ id: "abc", name: "Editor" }], defaultHandler: "abc" };
store.showOperations();
store.guestChoice(["/a"], "open", previous, apps);
assert.equal(host.dialog.value.kind, "operations");
store.openInfo("Details", ["name"]);
const lines = host.dialog.value.lines;
store.guestProperties(lines, apps);
store.guestProperties(lines, apps);
assert.deepEqual(host.dialog.value.lines, ["name", "MIME type: text/plain", "Opens with: Editor"]);
store.guestDefaultResult("/a", false);
assert.equal(host.error.value, "Cannot save guest default for /a");
store.guestDefaultResult("/a", true);
assert.equal(host.status.value, "Default application changed");

const initial = require("./store-loader.js")();
const settings = { ZX_NAMESPACE_ROOT: "/private", ZX_NAMESPACE_HOME: "/home" };
initial.bindStore({ env: key => settings[key] ?? null, normalize: path => path,
  joinPath: (a, b) => a + "/" + b, DEFAULT_ZOOM: [4, 1, 0],
  readData: () => JSON.stringify({ items: ["/a", 1, "bad"], hidden: ["/a", "/b"], labels: { "/a": "A" } }),
  parseJson: text => ({ ok: true, value: JSON.parse(text) }),
  bookmarkAddress: path => path.startsWith("/"), isList: Array.isArray,
  isRecord: x => !!x && typeof x === "object", hiddenBookmarks: host.hiddenBookmarks,
  bookmarkLabels: host.bookmarkLabels });
assert.equal(initial.initializeFolders(), "/home");
assert.equal(initial.userFolder("DESKTOP", "Desktop"), "/home/Desktop");
assert.deepEqual(initial.loadBookmarks(), ["/a"]);
assert.deepEqual(host.hiddenBookmarks.value, ["/a"]);
assert.deepEqual(host.bookmarkLabels.value, { "/a": "A" });
const first = initial.makeTab("/home");
first.zoomLevels[0] = 7;
initial.localFilesChanged();
const second = initial.makeTab("/home");
assert.notEqual(first.id, second.id);
assert.equal(second.seenChanges, 1);
assert.equal(second.zoomLevels[0], 4);

// Initialize through the production import path. Both controllers must keep
// their signal identities and share the original tab, even after a second init.
const device = {
  signal: value => ({ value }), env: key => settings[key],
  readData: (_, key, initial) => key === "explain-templates" ? "0" : initial,
  parseJson: text => ({ ok: true, value: JSON.parse(text) }),
  filesystem: () => ({ ok: true }), focus() {}
};
let previewStarts = 0;
const dependencies = {
  "./model-state.c": { modelValue: () => ({ value: false }) },
  "./model.c": { joinPath: (a, b) => a + "/" + b },
  "./tab-path.c": { normalize: path => path },
  "./guest-apps.c": {
    guestMode: () => ({ restricted: true, guestApps: true }),
    guestHandlers: () => Promise.resolve(apps),
    saveGuestDefault: () => Promise.reject(new Error("registry unavailable"))
  },
  "./server-preview.c": { previewSignal() { previewStarts++; } }
};
const load = name => name.startsWith("ziran/") ? device : dependencies[name] || {};
dependencies["./copy-policy.c"] = require("./controller-loader.js")("copy-policy");
dependencies["./copy-state.c"] = require("./controller-loader.js")("copy-state", device, "initializeCopyPolicy", load);
const local = dependencies["./store-core.c"] = require("./store-loader.js")(device, load);
const remote = require("./network-loader.js")(device, load);
const mounted = remote.initializeNetwork();
const state = local.initializeStore();
assert.equal(remote.initializeNetwork(), mounted);
assert.equal(previewStarts, 1);
assert.equal(local.storeValue("tabs"), state.tabs);
assert.equal(local.currentTab().id, "tab-1");
assert.equal(local.currentTab().cwd, "/home");
assert.equal(state.explainTemplates.value, false);
assert.equal(remote.networkValue("serverQueue"), mounted.serverQueue);
for (const key of ["mountedParents", "networkRevision", "serverHistoryPending", "dialog"])
  assert.equal(mounted[key], state[key]);

async function registryReplies() {
  local.openInfo("Details", ["name"]);
  local.addApplicationDetails(state.dialog.value.lines, { path: "/a" });
  await Promise.resolve();
  assert.deepEqual(state.dialog.value.lines, ["name", "MIME type: text/plain", "Opens with: Editor"]);
  local.addApplicationDetails(state.dialog.value.lines, { path: "/a" });
  local.closeDialog();
  await Promise.resolve();
  assert.equal(state.dialog.value.kind, "");
  local.openDialog({ ...local.makeDialog("defaultApp"), text: "/a", value: "abc" });
  local.confirmDefault();
  await Promise.resolve();
  assert.equal(state.error.value, "Cannot save guest default for /a");
}
registryReplies().catch(error => { console.error(error); process.exitCode = 1; });
