const assert = require("node:assert/strict");
const { columnDefaults, columnLayout, decodeColumns, dragColumns, editColumn } = require("./band-loader.js");
const rows = columnDefaults();
const decode = (value) => decodeColumns(JSON.stringify(value));
assert.equal(rows.length, 16);
assert.deepEqual(columnLayout(rows, null, 0).map((c) => c.width), [42, 16, 18, 24]);
const moved = editColumn(rows, 0, 1, 0);
for (const size of [9, 14, 15, 16]) assert.deepEqual(decode(moved.slice(0, size)), moved);
for (const invalid of [null, { id: 0 }, { ...rows[0], visible: false }, { ...rows[0], id: 1.5 }, rows[1]])
  assert.deepEqual(decode([moved[0], invalid, ...moved.slice(2)]), rows);
assert.deepEqual(editColumn(rows, 0, 0, 0), rows);
assert.equal(editColumn(rows, 1, 0, 0)[1].visible, false);
assert.equal(editColumn(rows, 1, 0, 100)[1].width, 80);
for (const [motion, left] of [[-900, 6], [-0.5, 42], [0.5, 43], [900, 52]]) {
  const next = dragColumns(rows, 0, 1, motion);
  assert.equal(next[0].width, left);
  assert.equal(next[0].width + next[1].width, 58);
  assert.deepEqual(next.slice(2), rows.slice(2));
}
const fit = columnLayout(moved, [20, 40, 20, 20], 220);
assert.deepEqual(fit.map((c) => c.width), [20, 60, 10, 10]);
console.log("Saved column layout, editing, drag constraints and automatic widths passed");
const { detailText } = require("./band-loader.js");
const file = { kind: "file", name: "test.TXT", uid: 0, gid: 0, group: "root", size: 0, mode: 0o4750, links: 2 };
const field = (id, row = file) => detailText(row, id, "/docs/test.TXT", "Text");
assert.equal(field(2), "Text");
assert.equal(field(4), "txt");
assert.equal(field(5), "rwsr-x---");
assert.equal(field(6), "0");
assert.equal(field(7), "/docs");
assert.equal(field(9), "0");
assert.equal(field(10), "root");
assert.equal(field(13), "2");
for (const id of [3, 8, 11, 12, 14, 15]) assert.equal(field(id), "");
for (const id of [1, 4, 6]) assert.equal(field(id, { ...file, kind: "dir" }), "");
console.log("File metadata and missing fields passed");
const { networkIcon, serverEntry } = require("./band-loader.js");
const directory = { name: "Documents", browse: true };
assert.equal(networkIcon(directory, true), "folder");
assert.equal(networkIcon(directory, false), "network-server");
assert.equal(networkIcon({ name: "link", link: true }, true), "emblem-symbolic-link");
for (const [name, icon] of [["a.PDF", "application-pdf"], ["b.mp4", "video-x-generic"], ["c.txt", "text-x-generic"], ["d.png", "image-x-generic"]])
  assert.equal(networkIcon({ name, file: true }, true), icon);
const metadata = { name: "file", uid: 0, gid: 7, size: 0, modified: 42, revision: "r1" };
assert.deepEqual(serverEntry({ ...metadata, file: true }), { ...metadata, kind: "file" });
assert.equal(serverEntry(directory).kind, "dir");
assert.equal(serverEntry({ ...directory, link: true }).kind, "other");
console.log("Mounted file metadata and discovery versus folder icons passed");
