const assert = require("node:assert/strict");
const run = require("./compiled-fixture.js")("navigation-history");
// Thunar Ctrl+L traversal, Ctrl+T next to an existing background tab, then
// independent Back/Forward and a branch in the duplicate.
assert.deepEqual(run(), [
  ["/First"], ["/Third"], ["/First"], ["/Third"], "/Third",
  1, ["/Second", "/Second", "/Fourth"], true, true, true, true,
  "/Third", "/First", ["/First"], [],
  "/Second", ["/First"], ["/Third"], "/Fourth", "/First"
]);
