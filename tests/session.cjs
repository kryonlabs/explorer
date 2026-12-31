const assert = require("node:assert/strict");
const controller = require("./controller-loader.js");
const signal = value => ({ value });
const writes = [], opened = [];
let data;
const host = {
  signal, env: () => "/root", desktopCapabilities: () => ({ network: false }),
  readData: () => data,
  writeData: (_, key, text) => { assert.equal(key, "session"); writes.push(text); },
  parseJson(text) {
    try { return { ok: true, value: JSON.parse(text) }; }
    catch { return { ok: false }; }
  }
};
const state = {
  tabs: signal([{}]), error: signal(""), NETWORK: "network:///",
  split: signal(false), activePane: signal(0), splitRatio: signal(50)
};
const tabs = [{ cwd: "/a" }, { cwd: "sftp://remote" }, { cwd: "/trash" }];
const modules = {
  "./interaction-state.c": { navigationValue: key => state[key] },
  "./navigation.c": {
    paneTabs: () => tabs, paneActive: () => 2,
    toggleSplit: () => { state.split.value = !state.split.value; },
    activatePane: i => { state.activePane.value = i; }
  },
  "./store-core.c": {
    storeValue: key => state[key], isTrashPath: path => path === "/trash",
    resolveTrash: () => "", selectTab: i => opened.push(i),
    navigate(path) {
      if (path === "/gone") state.error.value = "Missing";
      else opened.push(path);
    },
    newTab: path => opened.push(path)
  }
};
const api = controller("session", host, "reopenSignal", name =>
  name.startsWith("ziran") ? host : modules[name]);
assert.equal(api.reopenSignal().value, false);
api.toggleSession();
assert.deepEqual(JSON.parse(writes[0]).panes, [{ paths: ["/a", "trash:///"], active: 1 }]);
api.saveSession(500);
tabs[0].cwd = "/b";
api.saveSession(999);
assert.equal(writes.length, 1);
api.saveSession(1000);
assert.equal(writes.length, 2);

data = "{";
assert.equal(api.restoreSession(), false);
data = JSON.stringify({ root: "/root", ratio: "60", panes: [
  { paths: [null, "/gone", "network:///", "/b", "/c"], active: 4 },
  { paths: ["trash:///"] }
] });
assert.equal(api.restoreSession(), true);
assert.deepEqual(opened, ["/b", "/c", 1]);
assert.equal(state.error.value, "");
assert.equal(state.split.value, false);
assert.equal(state.activePane.value, 0);
assert.equal(state.splitRatio.value, 50);
api.toggleSession();
assert.equal(writes.at(-1), "{}");
