const assert = require("node:assert/strict");
const run = require("./compiled-fixture.js")("expanded-model");
assert.deepEqual(run(), [
  true,
  "/dir/a2",
  "/dir/a10",
  1,
  "1 0 1 0",
  "2 0 8 0",
  "",
  "A!a!",
  "Aa!",
  "/dir/b",
  5,
  3,
  false,
  true
]);
