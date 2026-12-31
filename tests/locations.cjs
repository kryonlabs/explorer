const assert = require("node:assert/strict");
const locations = require("./locations-loader.js");
assert.equal(locations.localFilePath("file://LOCALHOST/a%23b/%C3%A9"), "/a#b/é");
for (const bad of ["file:///a%00", "file:///a%2fb", "file://server/share", "file:///a%", "file:///%C3"]) {
  assert.equal(locations.localFilePath(bad), "", bad);
}
for (const bad of ["dav://u%3Ap@host", "smb://a/%2F", "sftp://host/%00", "dav://a/%", "ftp://host/a?x"]) {
  assert.equal(locations.serverAddress(bad), false, bad);
}
assert.equal(locations.bookmarkAddress("computer:///"), true);
assert.deepEqual(locations.gtkBookmarks("file:///a%20b A B\r\nsmb://server/share\nfile://remote/temp"), [
  { path: "/a b", label: "A B" }, { path: "smb://server/share", label: "" }
]);
const mounts = [{uri:"smb://server/",name:"Server"},{uri:"smb://server/share/",name:"Share"}];
assert.deepEqual(locations.mountedTrail("smb://server/share/A%20B/", mounts), [
  mounts[1], {uri:"smb://server/share/A%20B/",name:"A B"}
]);
assert.deepEqual(locations.mountedTrail("smb://server/share/%2e%2e/", mounts), []);
assert.deepEqual(locations.userFolders('XDG_MUSIC_DIR="$HOME/音楽"\nXDG_VIDEOS_DIR="$(bad)"\nXDG_DESKTOP_DIR="/a\\"b" # custom', "/"), {XDG_MUSIC_DIR:"/音楽",XDG_DESKTOP_DIR:'/a"b'});
console.log("URI parsing, mount boundaries and XDG folders passed");
assert.equal(locations.encodeSegment("a/b c#é"), "a%2Fb%20c%23%C3%A9");
assert.equal(locations.bulkArguments(["explorer", "--", "-B"]), false);
assert.equal(locations.bulkArguments(["explorer", "--bulk-rename", "--"]), true);
