const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("../../../ziran/ziran/node_modules/typescript");
const js = ts.transpileModule(
  fs.readFileSync(`${__dirname}/../src/marks.tsx`, "utf8"),
  {
    fileName: "marks.tsx",
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022
    }
  }
).outputText;
const file = { name: "report", id: "4:72", path: "/a/report" };
const folder = { name: "report", path: "/b/report", kind: "dir" };
const tab = { entries: [file, folder], selected: [true, false] };
let data = "[]";
function boot(root, rootId = "1:10", calls = []) {
  const host = {
    signal: (value) => ({ value }),
    env: () => root,
    filesystem: ({ path }) => {
      calls.push(path);
      return { ok: true, entry: path === folder.path ? folder : { id: rootId } };
    },
    readData: () => data,
    writeData: (ns, key, value) => {
      assert.equal(ns, "explorer");
      assert.equal(key, "marks");
      data = value;
    },
    parseJson: (text) => ({ ok: true, value: JSON.parse(text) }),
    currentTab: () => tab,
    targets: () => tab.entries.filter((_, i) => tab.selected[i]),
    entryPath: (_, entry) => entry.path,
    focusFiles() {}
  };
  const marks = {};
  function load(name) {
    if (name === "./marks.c") return require("./marks-loader.js");
    if (name === "./marks-controller.c")
      return require("./controller-loader.js")("marks-controller", host, "initializeMarks", load);
    return host;
  }
  new Function("require", "exports", js)(load, marks);
  return marks;
}
let marks = boot("/one");
function control(label) {
  const queue = [marks.MarksDialog()];
  for (const node of queue) {
    if (!node || typeof node !== "object") continue;
    if (
      node.props?.["aria-label"] === label ||
      (node.type === "button" && node.children.includes(label))
    )
      return node.props;
    queue.push(...node.children);
  }
  assert.fail(label);
}
const click = (label) => control(label).onClick();
const read = (entry) => marks.fileMark(entry, entry.path);
marks.openMarks();
control("Foreground").onInput("#ff00ff;display:none");
assert.equal(control("Apply").disabled, true);
control("Foreground").onInput("#aA1234");
click("Background #ffe49a");
click("Favorite");
click("Apply");
assert.equal(marks.marksOpen.value, false);
marks = boot("/one");
assert.equal(read(file).foreground, "#aA1234");
assert.equal(read(file).background, "#ffe49a");
assert.equal(read({ ...file, path: "/renamed" }).emblems, 1);
assert.equal(read({ ...file, id: "4:73" }).emblems, 0);
assert.equal(boot("/two").fileMark(file, file.path).emblems, 0);
assert.equal(boot("/one", "1:11").fileMark(file, file.path).emblems, 0);
tab.selected = [true, true];
marks.openMarks();
click("Done");
click("Apply");
assert.equal(read(file).emblems, 3);
assert.equal(read(folder).emblems, 2);
const shortcuts = [folder.path, "network:///"];
assert.equal(marks.refreshBadges(0, [], shortcuts), true);
assert.equal(marks.shortcutBadge(folder.path), "✓");
marks.shortcutEmblems.value = false;
assert.equal(marks.shortcutBadge(folder.path), "");
marks.shortcutEmblems.value = true;
assert.equal(read(folder).foreground, "");
assert.equal(read(file).foreground, "#aA1234");
assert.equal(read({ ...folder, path: "/c/report" }).emblems, 0);
marks.openMarks();
click("Clear all");
click("Cancel");
assert.equal(read(file).emblems, 3);
marks.openMarks();
click("Clear all");
click("Apply");
assert.deepEqual(JSON.parse(data), []);
assert.equal(marks.refreshBadges(1, [], shortcuts), true);
assert.equal(marks.shortcutBadge(folder.path), "");

// Properties can have been opened by another app on a different file.
marks.openMarks([folder]);
click("Important");
click("Apply");
assert.equal(read(folder).emblems, 8);
assert.equal(read(file).emblems, 0);

// Re-read at Apply so an unrelated edit from another window survives. Hard
// links sharing one identity should only produce one persisted row.
marks.openMarks([file, { ...file, path: "/link" }]);
click("Loved");
const other = { ...JSON.parse(data)[0], emblems: 9 };
data = JSON.stringify([
  other,
  null,
  12,
  { ...other, emblems: 1.5 },
  { ...other, background: "#123456;display:none" },
  { ...other, emblems: 16 }
]);
click("Apply");
assert.equal(JSON.parse(data).length, 2);
assert.equal(read(folder).emblems, 9);
assert.equal(read(file).emblems, 4);
assert.equal(marks.emblemText(15, true), ", Favorite, Done, Loved, Important");
assert.equal(marks.emblemText(15, false), "★✓♥!");
assert.equal(
  marks.markStyle("#ff1122", "#112233"),
  "color:#ff1122;background:#112233;"
);

// A new shortcut list is scanned four slots at a time, ignoring remote URIs.
const paths = ["/one", "network:///", "/two", "/three", folder.path];
const calls = [];
const tracked = boot("/one", "1:10", calls);
calls.length = 0;
assert.equal(tracked.refreshBadges(10, [], paths), false);
assert.deepEqual(calls, ["/one", "/two", "/three"]);
assert.equal(tracked.refreshBadges(11, [], paths), true);
assert.equal(tracked.shortcutBadge(folder.path), "★!");
calls.length = 0;
tracked.refreshBadges(5009, [], paths);
assert.deepEqual(calls, []);
tracked.refreshBadges(5010, [], paths);
assert.deepEqual(calls, ["/one", "/two", "/three"]);
