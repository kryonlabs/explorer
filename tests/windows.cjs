const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const signal = value => ({ value });
const panes = [[{ cwd: "/" }, { cwd: "recent:" }], [{ cwd: "/trash" }, { cwd: "/docs" }]];
let event = { ok: true }, polls = 0, quits = 0, asleep = false, withdrawn = false;
const sizes = [], restored = [], paths = [], layouts = [];
const host = {
  busy: signal(false), error: signal(""), dialog: signal({}), confirmClose: signal(true),
  split: signal(true), activePane: signal(1), splitRatio: signal(35), titleSuffix: signal(true),
  currentTab: () => panes[1][1], paneTabs: i => panes[i], paneActive: () => 1,
  insideTrash: path => path === "/trash", isTrash: () => host.insideTrash(host.currentTab().cwd),
  virtualName: path => path === "recent:" ? "Recent" : "", baseName: path => path.slice(1),
  makeDialog: kind => ({ kind }), openDialog: d => host.dialog.value = d,
  closeDialog: () => host.dialog.value = {}, quitWindow: () => quits++,
  restorePanes: (...args) => restored.push(args), focusFiles: () => restored.push("focus"),
  trackSize: (...args) => sizes.push(args), sleeping: () => asleep, withdraw: () => withdrawn,
  desktopCapabilities: () => ({ windowGroup: true }), pollWindows: () => { polls++; return event; },
  desktopRequest: () => ({ ok: false, message: "Rejected" })
};
const binary = process.argv[2];
const core = require("./windows-loader.js")(() => host, host,
  binary ? input => JSON.parse(execFileSync(binary, [input], { encoding: "utf8" })) : undefined);
const ts = require("../../../ziran/ziran/node_modules/typescript");
const source = require("node:fs").readFileSync(`${__dirname}/../src/windows.ts`, "utf8");
const w = {};
new Function("require", "exports", ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
}).outputText)(() => core, w);
for (const [path, title] of [["/", "File System"], ["/trash", "Trash"], ["recent:", "Recent"], ["/docs", "docs"]]) {
  host.currentTab().cwd = path;
  assert.equal(w.explorerTitle(), title + " — File Manager");
}
const layout = [["/", "/docs"], 1, 1, 0, 35];
w.restoreLocalTabs(...layout);
assert.deepEqual(restored, []);
assert.equal(w.startLocalTabs(), true);
assert.equal(w.startLocalTabs(), false);
w.restoreLocalTabs(...layout);
assert.deepEqual(restored, [layout, layout, "focus"]);
w.onDirectoryChanged(path => paths.push(path));
w.onLocalTabsChanged((...args) => layouts.push(args));
assert.equal(w.tickWindows(0), true);
assert.equal(w.tickWindows(1), false);
assert.deepEqual(layouts, [layout]);
assert.deepEqual(paths, ["/docs"]);
assert.equal(polls, 1);
host.currentTab().cwd = "recent:";
assert.equal(w.tickWindows(2), true);
assert.deepEqual(paths, ["/docs", ""]);
assert.deepEqual(layouts[1], [["/"], 0, 0, 0, 35]);
host.busy.value = true;
event = { ok: true, closeRequested: true };
assert.equal(w.tickWindows(100), false);
assert.equal(host.error.value, "");
assert.equal(w.mayCloseWindow(), false);
assert.match(host.error.value, /Finish or cancel/);
host.busy.value = false;
event.closeRequested = false;
assert.equal(w.tickWindows(200), false);
assert.equal(quits, 0);
w.closeWindows(true);
assert.equal(host.dialog.value.value, "all");
assert.equal(host.dialog.value.text, "This window has 4 open tabs.");
panes[0].pop();
w.confirmWindowClose();
assert.equal(host.dialog.value.index, 3);
w.confirmWindowClose();
assert.equal(host.error.value, "Rejected");
assert.deepEqual(sizes.at(-1), [0, true]);
withdrawn = true;
w.closeWindows(false, true);
assert.equal(quits, 0);
event.closeRequested = true;
assert.equal(w.tickWindows(300), true);
assert.equal(host.dialog.value.value, "exit");
w.confirmWindowClose();
assert.equal(quits, 1);
asleep = true;
assert.equal(w.tickWindows(400), true);
assert.equal(quits, 2);
event.ok = false;
assert.equal(w.tickWindows(500), false);
assert.equal(quits, 3);
w.tickWindows(600);
assert.equal(polls, 6);
