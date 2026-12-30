const assert = require("node:assert/strict");
const path = require("./band-loader.js");
const names = { "sftp://host/": "Server", "sftp://host/a": "a" };
const home = "/home/local";
assert.equal(path.normalize("/../../foo///../bar/./résumé/"), "/bar/résumé");
assert.equal(path.resolveLocation("/tmp", "~/docs", home, names), home + "/docs");
assert.equal(path.resolveLocation("computer:///", "docs", home, names), home + "/docs");
assert.equal(path.resolveLocation("/tmp", "sftp://host/a", home, names), "sftp://host/a");
assert.deepEqual(path.breadcrumbTrail("/a/b/", {}, names), ["/", "/a", "/a/b"]);
assert.deepEqual(path.breadcrumbTrail("recent:///", {}, names), []);
assert.deepEqual(path.breadcrumbTrail("sftp://host/a", {
  "sftp://host/a": "sftp://host/", "sftp://host/": "sftp://host/a"
}, names), ["sftp://host/", "sftp://host/a"]);
const old = ["/1", "/2", "/3"];
assert.deepEqual(path.visitHistory("/4", old, ["/5"], true, 3), {
  back: ["/2", "/3", "/4"], forward: []
});
assert.deepEqual(path.visitHistory("/4", old, ["/5"], false, 3), {
  back: old, forward: ["/5"]
});
const prev = path.historyStep("/4", old, ["/5"], true, 2);
assert.deepEqual(prev, { cwd: "/2", back: ["/1"], forward: ["/5", "/4", "/3"] });
assert.deepEqual(path.historyStep(prev.cwd, prev.back, prev.forward, false, 2), {
  cwd: "/4", back: old, forward: ["/5"]
});
for (const distance of [0, -1, 1.5, 4])
  assert.equal(path.historyStep("/4", old, [], true, distance), null);
