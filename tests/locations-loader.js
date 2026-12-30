const run = require("./compiled-fixture.js")("locations");
for (const name of ["localFilePath", "serverAddress", "mountedTrail", "bookmarkAddress", "gtkBookmarks", "userFolders"]) {
  exports[name] = (...args) => run(JSON.stringify([name, ...args]));
}
