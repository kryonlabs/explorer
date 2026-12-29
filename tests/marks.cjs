const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("../../../ziran/ziran/node_modules/typescript");
const js = ts.transpileModule(
  fs.readFileSync(`${__dirname}/../src/marks.tsx`, "utf8"),
  {
    fileName: "marks.tsx",
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
      jsxFactory: "node"
    }
  }
).outputText;
const file = { name: "report", id: "4:72", path: "/a/report" };
const folder = { name: "report", path: "/b/report", kind: "dir" };
const tab = { entries: [file, folder], selected: [true, false] };
let data = "[]";
function boot(root, rootId = "1:10") {
  const host = {
    signal: (value) => ({ value }),
    env: () => root,
    filesystem: ({ path }) => ({
      ok: true,
      entry: path === folder.path ? folder : { id: rootId }
    }),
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
  new Function("require", "exports", "node", js)(
    () => host,
    marks,
    (type, props, ...children) => ({ type, props, children: children.flat() })
  );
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
