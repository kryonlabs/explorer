const assert = require("node:assert/strict");
const policy = require("./controller-loader.js")("copy-policy");
const { dirname } = require("node:path").posix;
const batch = n => Array.from({ length: n }, (_, i) => ({
  path: `/disk/${i}`, destination: `/dest/${i}`
}));
let reads;
const stat = ({ path }) => {
  reads.push(path);
  return { ok: true, entry: { device: "local" } };
};
function parallel(count, devices = [], volumes = []) {
  reads = [];
  return policy.allowParallelCopy(3, batch(count), batch(1), devices, volumes, dirname, stat);
}
assert.equal(parallel(127), true);
assert.equal(reads.length, 130);
assert.equal(reads.filter(path => path === "/dest").length, 2);
assert.equal(parallel(128), false);
assert.equal(reads.length, 128);
assert.equal(parallel(1, [{ path: "/disk", canEject: true }]), false);
assert.deepEqual(reads, []);
assert.equal(parallel(1, [{ path: "/dis", uri: "dav://server/" }]), true);
assert.equal(parallel(1, [], [{ path: "/", removable: true }]), false);
assert.equal(parallel(1, [], [{ path: "/dest", removable: true }]), false);
assert.deepEqual(reads, ["/disk/0"]);
