const assert = require("node:assert/strict");
const run = require("./compiled-fixture.js")("interaction");
assert.deepEqual(run(), [
  false, 0, false, 50, false, ["updated"], [], false, "", 0, [], false, false,
  7, 9, true, false, "folder-download", "", false, true, true,
  "Select by name · a", [0, -1], false, true, true, "", "", 50, false, 9
]);
const core = require("./interaction-loader.js")();
const places = core.placeState("/home", () => "/home", "recent:///");
assert.equal(core.placeIcon(places, "/home"), "user-home");
core.togglePlace(places, -1);
assert.deepEqual(places.visible.value, Array(9).fill(true));
const clicks = core.clickState();
assert.equal(core.repeatedClick(clicks, "tab", 0, "/", {}, 100), false);
core.resetClick(clicks);
assert.equal(core.repeatedClick(clicks, "tab", 0, "/", {}, 101), false);
