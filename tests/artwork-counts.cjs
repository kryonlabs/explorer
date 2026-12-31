const assert = require("node:assert/strict");
const controller = require("./controller-loader.js");
const released = [],
  requests = [],
  pages = [],
  reads = [];
const tab = {
  cwd: "/",
  focus: 0,
  selected: [true],
  entries: [
    { path: "/a", modified: 1, type: "Image" },
    { path: "/b" },
    { path: "/c", revision: "r", type: "Image" },
  ],
};
const store = {
  currentTab: () => tab,
  selectedEntry: () => tab.entries[tab.focus],
  selectionCount: (selected) => selected.filter(Boolean).length,
  entryPath: (_, entry) => entry.path,
  serverPath: (path) => path.startsWith("smb:"),
  clickRow: (index) => {
    tab.focus = index;
  },
  isTrash: () => false,
  mountedParents: {},
};
const host = {
  signal: (value) => ({ value }),
  desktopCapabilities: () => ({
    icons: true,
    thumbnails: true,
    launchers: true,
  }),
  desktopRequest: ({ image }) => released.push(image),
  inspectLauncher: () => ({ ok: true, name: "Viewer", icon: "viewer" }),
  desktopArtwork: (request) => {
    requests.push(request);
    return {
      ok: true,
      image: request.size,
      sourceWidth: 700,
      sourceHeight: 300,
    };
  },
  filesystem: (request) => {
    reads.push(request);
    return pages.shift();
  },
};
function load(name) {
  if (name === "./store-core.c") return { ...store, storeValue: key => store[key] };
  if (name === "./model.c" || name === "./file-type.c")
    return {
      entryType: (e) => e.type,
      canReadImage: () => true,
      showThumbnail: () => false,
    };
  if (name === "./interaction-state.c") return { sidebarPlaceIcon: () => "" };
  return host;
}
const art = controller("artwork", host, "initializeArtwork", load);
const state = art.initializeArtwork();
assert.equal(art.imageDimensions(), "");
assert.ok(art.tickArtwork());
assert.equal(art.imageDimensions(), " · 700 × 300");
assert.deepEqual(released, [1]);
art.previewSelection();
art.stepPreview(1);
assert.equal(state.imagePreview.value, "/c");
assert.equal(state.imageRevision.value, "r");
art.tickArtwork();
assert.equal(art.artwork("/c", "r", 512, true).image, 512);
state.imagePreview.value = "";
art.tickArtwork();
art.tickArtwork();
assert.deepEqual(released, [1, 512, 512]);
art.requestArtwork("/view.desktop", "1", 32, false);
art.tickArtwork();
assert.equal(
  art.artwork("/view.desktop", "1", 32, false).launcherName,
  "Viewer",
);
assert.deepEqual(requests.at(-1), {
  op: "themeIcon",
  name: "viewer",
  size: 32,
});
art.windowIcon();
art.tickArtwork();
assert.equal(art.windowIcon(), 64);
assert.equal(requests.at(-1).name, "drive-harddisk");
state.changeWindowIcon.value = false;
assert.equal(art.windowIcon(), undefined);
host.desktopCapabilities = () => ({});
art.requestArtwork("/offline", "", 32, false);
art.tickArtwork();
assert.equal(
  art.artwork("/offline", "", 32, false).error,
  "Artwork unavailable on this host",
);

const counts = controller(
  "folder-counts",
  host,
  "initializeFolderCounts",
  load,
);
counts.initializeFolderCounts();
const local = { kind: "dir", path: "/a", modified: 1 };
const listing = {
  entries: [{ ...local, link: true }, local, { ...local, path: "smb://a" }],
};
pages.push(
  { ok: true, cursor: 42, entries: [1] },
  { ok: true, entries: [1] },
  { ok: false },
  {},
);
assert.equal(counts.tickCounts(0, listing, 0, 3), false);
assert.equal(counts.tickCounts(1, listing, 0, 3, false, true), true);
assert.equal(counts.folderLabel(1, "smb://a", "1"), "1 item");
assert.equal(counts.tickCounts(0, listing, 0, 3), false);
assert.deepEqual(reads, [
  { action: "list", path: "/a" },
  { action: "list", path: "smb://a" },
  { action: "next", handle: 42 },
  { action: "close", handle: 42 },
]);
assert.equal(counts.tickCounts(0, listing, 0, 3), false);
assert.equal(reads.length, 4);
local.modified++;
pages.push({ ok: true, cursor: 43 }, {}, { ok: true, entries: [] });
counts.tickCounts(0, listing, 0, 3);
local.modified++;
assert.equal(counts.tickCounts(0, listing, 0, 3), true);
assert.deepEqual(reads.at(-2), { action: "close", handle: 43 });
assert.equal(counts.folderLabel(0, "/a", "3"), "0 items");
assert.equal(counts.folderLabel(0, "/a", "2"), "");
