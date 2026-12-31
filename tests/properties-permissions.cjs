// Reference cases from Thunar's General and Permissions tabs on private Xvfb.
const assert = require("node:assert/strict");
const path = require("node:path").posix;
const store = require("./store-loader.js")({});
const pages = [],
  requests = [];
const host = {
  tabs: { value: [{ cwd: "/probe", seenChanges: 0 }] },
  active: { value: 0 },
  queued: { value: [] },
  executeMask: 0o111,
  propertyPageSize: 6,
  focus() {},
  tickBranches() {},
  pollGuestApps() {},
  parentPath: path.dirname,
  joinPath: path.join,
  entryType: (entry) => (entry.kind === "dir" ? "Folder" : "File"),
  permissions: () => "rwxr-x---",
  renameSelection: () => [0, 1],
  addAllocation: (sum, n) => sum + n,
  appendSizes(lines, bytes) {
    lines.push(`${bytes} bytes`);
  },
  filesystem(request) {
    requests.push(request);
    return pages.shift();
  },
};
for (const name of [
  "dialog",
  "busy",
  "permissionAction",
  "includePermissionContents",
  "promptValue",
  "grantBits",
  "removeBits",
  "recursivePermissions",
  "childMode",
  "propertyError",
  "error",
])
  host[name] = { value: false };
store.bindStore(host);
function item(name, mode, kind = "file") {
  return {
    name,
    path: `/probe/${name}`,
    kind,
    mode,
    revision: name,
    size: 4,
    allocatedSize: 4096,
  };
}
const folder = item("sample", 0o640, "dir");
const lines = () => host.dialog.value.lines;
const changes = () =>
  store.permissionChanges(host.dialog.value, host.promptValue.value);
const child = (name, kind) => ({ name, kind, size: 4, allocatedSize: 4096 });
const tick = () => store.tickFilesystem(1);
store.showProperties([folder]);
assert.ok(lines().includes("Location: /probe"));
pages.push(
  { ok: true, cursor: 4, entries: [child("inner", "directory")] },
  { ok: true, entries: [child("two.txt", "file")] },
  { ok: true, entries: [child("next", "directory"), child("one.txt", "file")] },
  { ok: true, entries: [] },
);
for (let i = 0; i < 4; i++) tick();
assert.deepEqual(requests[1], { action: "next", handle: 4 });
assert.ok(lines().includes("Content: 5 items (2 files, 3 folders)"));
assert.ok(lines().includes("8 bytes"));
store.showProperties([
  folder,
  { ...item("two.txt", 0o644), path: "/probe/sample/two.txt" },
]);
pages.push(
  {
    ok: true,
    entries: [child("inner", "directory"), child("two.txt", "file")],
  },
  { ok: false },
);
tick();
tick();
assert.ok(lines().includes("Partial content: 3 items (1 file, 2 folders)"));
assert.ok(lines().includes("Folders skipped or incomplete: 1"));
const files = [item("one.txt", 0o600), item("two.txt", 0o644)];
store.showProperties(files);
assert.ok(lines().includes("Content: 2 items (2 files, 0 folders)"));
store.editPermissions(files);
assert.match(store.permissionPreview(), /Only run programs you trust/);
store.adjustPermissions();
assert.equal(store.permissionSet(0o100), true);
assert.equal(store.permissionSet(0o001), true);
assert.equal(store.permissionMixed(0o040), true);
assert.deepEqual(
  changes().map((t) => t.mode),
  [0o711, 0o755],
);
store.adjustPermissions();
assert.equal(store.permissionSet(0o001), false);
assert.equal(store.permissionMixed(0o040), true);
assert.deepEqual(changes(), []);
store.editPermissions([
  folder,
  item("other", 0o701, "dir"),
  item("ok", 0o755, "dir"),
]);
assert.match(store.permissionPreview(), /Inconsistent folder permissions/);
store.adjustPermissions();
assert.doesNotMatch(store.permissionPreview(), /Inconsistent/);
assert.equal(store.permissionSet(0o100), true);
assert.equal(store.permissionMixed(0o010), true);
assert.deepEqual(
  changes().map((t) => [t.expected, t.mode]),
  [
    ["sample", 0o750],
    ["other", 0o700],
  ],
);
store.adjustPermissions();
assert.equal(store.permissionMixed(0o100), true);
store.togglePermission(0o100);
assert.deepEqual(
  changes().map((t) => t.mode),
  [0o740],
);
store.editPermissions([folder]);
assert.match(store.permissionPreview(), /Inconsistent/);
store.togglePermission(0o100);
store.togglePermission(0o010);
assert.doesNotMatch(store.permissionPreview(), /Inconsistent/);
store.editPermissions([folder, item("other", 0o750, "dir")]);
store.togglePermission(0o100);
store.togglePermission(0o010);
assert.doesNotMatch(store.permissionPreview(), /Inconsistent/);
assert.deepEqual(
  changes().map((t) => t.mode),
  [0o750],
);

// A stale handler or an unfinished rename must never change the default.
host.desktopCapabilities = () => ({ handlers: true, choose: true });
host.desktopHandlers = () => ({
  ok: true,
  mime: "text/plain",
  defaultHandler: "view",
  handlers: [{ id: "view", name: "Viewer" }, { id: "edit", name: "Editor" }],
});
store.showProperties([files[0]]);
const first = host.dialog.value.propertyHandlers;
assert.equal(lines()[first.defaultLine], "Opens with: Viewer");
store.showProperties([files[1]]);
store.choosePropertyHandler({ apps: first, index: 1 });
assert.equal(host.dialog.value.kind, "info");
const apps = host.dialog.value.propertyHandlers;
host.promptValue.value = "draft.txt";
store.choosePropertyHandler({ apps, index: 1 });
assert.equal(host.dialog.value.kind, "info");
host.promptValue.value = files[1].name;
store.choosePropertyHandler({ apps, index: 0 });
assert.equal(host.dialog.value.kind, "info");
store.choosePropertyHandler({ apps, index: 1 });
assert.equal(host.dialog.value.kind, "defaultApp");
assert.equal(host.dialog.value.text, files[1].path);
assert.equal(host.dialog.value.value, "edit");
