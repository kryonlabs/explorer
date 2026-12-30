import assert from "node:assert/strict";
import renameCore from "./rename-loader.js";
const { stemLength, expandedName, bulkName, renameRule, ruleProblem, offset, planRenames } = renameCore;

for (const [name, stem] of [
  ["résumé.txt", "résumé"], ["a🍃.pdf", "a🍃"], [".profile", ".profile"],
  [".config.json", ".config"], ["trail.", "trail."], ["a.tar.gz", "a"],
  ["a.tar.GZ", "a"], ["v1.doc.tar.bz2", "v1.doc"], ["a.tar.zst", "a.tar"],
  ["file.a.gz", "file.a"], ["file.abcde.xz", "file"], ["file.abcdef.gz", "file.abcdef"]
]) {
  assert.equal(name.slice(0, stemLength(name, false)), stem);
  assert.equal(stemLength(name, true), name.length);
}

assert.equal(
  expandedName("{n}-{#}{e}", "archive.tar.gz", false, 12),
  "archive.tar-12.gz"
);
assert.equal(expandedName("{n}-{#}{e}", ".profile", false, 1), ".profile-1");
assert.equal(expandedName("{n}-{#}{e}", "my.dir", true, 2), "my.dir-2");
assert.equal(expandedName("{n}{e}", "{#}.jpg", false, 8), "{#}.jpg");
assert.equal(expandedName("{N}-{l}{e}", "Sample.Txt", false, 1), "SAMPLE-sample.Txt");
assert.equal(expandedName("photo-{#}{e}", "a.jpg", false, 1), "photo-1.jpg");

const rename = (mode, fields = {}, name = "Abc.tar.GZ", folder = false) => {
  const rule = { ...renameRule(mode), ...fields };
  assert.equal(ruleProblem(rule), "");
  return bulkName(name, folder, rule, 2);
};
assert.equal(rename("Number"), "Abc.tar-3.GZ");
assert.equal(
  rename("Number", { first: "0", second: "3", option: "Prefix" }),
  "002-Abc.tar.GZ"
);
assert.equal(rename("Number", { option: "Only" }, ".profile"), "3");
assert.equal(rename("Case", { option: "Lowercase", part: "Extension" }), "Abc.tar.gz");
assert.equal(rename("Case", { part: "Full name" }), "ABC.TAR.GZ");
assert.equal(rename("Case", { part: "Extension" }, "Dir.ext", true), "Dir.ext");
assert.equal(rename("Insert", { first: "1", second: "x" }), "Axbc.tar.GZ");
assert.equal(rename("Remove", { first: "1", second: "3" }), "Atar.GZ");
assert.equal(rename("Replace", { first: "a", second: "$1" }, "aaa.md"), "$1$1$1.md");
assert.equal(rename("Replace", { first: "GZ", part: "Extension" }), "Abc.tar");
assert.equal(rename("Pattern", { first: "{N}_{#}{e}" }), "ABC.TAR_3.GZ");
assert(ruleProblem({ ...renameRule("Remove"), first: "-2" }));
assert(ruleProblem({ ...renameRule("Number"), second: "13" }));
assert(ruleProblem(renameRule("Replace")));
assert.equal(ruleProblem({ ...renameRule("Date"), second: "%F_%a_%B_%H%M%S_%%_%G-%V" }), "");
assert(ruleProblem({ ...renameRule("Date"), second: "%Y%" }));
assert(ruleProblem({ ...renameRule("Date"), second: "%Q" }));
assert.equal(rename("Insert", { first: "2", second: "X" }, "a🍃b.txt"), "a🍃Xb.txt");
assert.equal(
  rename("Insert", { first: "0", fromEnd: true, second: "X" }, "a🍃b.txt"),
  "a🍃bX.txt"
);
assert.equal(
  rename("Insert", { first: "1", overwrite: true, second: "X" }, "a🍃b.txt"),
  "aXb.txt"
);
assert.equal(
  rename("Remove", { first: "1", fromEnd: true, second: "1" }, "a🍃b.txt"),
  "ab.txt"
);
assert.equal(rename("Case", { option: "Title case" }, "aB_cd-eF.txt"), "Ab_Cd-Ef.txt");
assert.equal(rename("Number", { separator: "_" }, "test.txt"), "test_3.txt");
assert.equal(
  rename(
    "Replace",
    { regex: true, first: "([a-z]+)([0-9]+)", second: "$2-$1", ignoreCase: true },
    "AbC23xyz1.txt"
  ),
  "23-AbC1-xyz.txt"
);
assert.equal(
  rename("Replace", { first: "a.", second: "$1", ignoreCase: true }, "A.a.ab.txt"),
  "$1$1ab.txt"
);
assert(ruleProblem({ ...renameRule("Replace"), first: "(", regex: true }));

assert.equal(rename("Number", { first: "a" }), "Abc.tar-c.GZ");
assert.equal(rename("Number", { first: "Y", option: "Prefix" }), "AA-Abc.tar.GZ");
assert.equal(rename("Number", { first: "z", option: "Text first", separator: "shot_" }), "shot_ab.GZ");
assert.equal(rename("Number", { first: "6", second: "3", option: "Text last", separator: "_scan" }), "008_scan.GZ");
assert(ruleProblem({ ...renameRule("Number"), first: "ab" }));

const keepEdges = { first: "2", second: "3", until: "end" };
assert.equal(rename("Remove", keepEdges, "AB-middle-123.txt"), "AB123.txt");
assert.equal(rename("Remove", keepEdges, "AB123.txt"), "AB123.txt");
assert.equal(rename("Remove", keepEdges, "tiny.txt"), "tiny.txt");
assert.equal(rename("Remove", keepEdges, "🍃Bzz1🍃3.txt"), "🍃B1🍃3.txt");
assert.equal(rename("Remove", { first: "1", second: "3", until: "start" }, "abcd.txt"), "ad.txt");
assert.equal(rename("Remove", { first: "3", fromEnd: true, second: "0", until: "end" }, "abcd.txt"), "a.txt");
assert.equal(rename("Remove", { first: "3", fromEnd: true, second: "3", until: "start" }, "abcd.txt"), "ad.txt");
assert(ruleProblem({ ...renameRule("Remove"), first: "3", second: "1", until: "start" }));
assert(ruleProblem({ ...renameRule("Remove"), first: "3", second: "3", fromEnd: true, until: "end" }));
assert(ruleProblem({ ...renameRule("Remove"), second: "-1", until: "end" }));

assert.equal(offset("A🍃Z", 1, 1, false), 3);
assert.equal(offset("A🍃Z", 3, 1, true), 1);
assert.equal(offset("A🍃Z", 4, 999999999, true), 0);
assert.equal(rename("Insert", { first: "1", overwrite: true, second: "🍃" }, "abc.txt"), "a🍃c.txt");
const checked = [];
assert.deepEqual(
  planRenames(["/a", "/b", "/c", "/other/a"], ["b", "c", "d", "a"], path => {
    checked.push(path);
    return false;
  }),
  { steps: [
    { index: 2, destination: "/d" },
    { index: 1, destination: "/c" },
    { index: 0, destination: "/b" }
  ], problem: "" }
);
assert.deepEqual(checked, ["/d"]);
for (const [paths, names, error] of [
  [[], [], /Select items/],
  [["/a"], [], /Select items/],
  [["/a"], [".."], /one file/],
  [["/a"], ["x/y"], /one file/],
  [["/a"], ["x\0y"], /one file/],
  [["/a", "/a"], ["b", "c"], /Repeated source/],
  [["/a", "/b"], ["x", "x"], /Duplicate destination/],
  [["/a", "/b"], ["b", "a"], /cycle/],
  [["/a", "/a/dir/b"], ["folder", "c"], /separately/],
  [["/a", "/b"], ["free", "taken"], /Already exists/]
]) {
  const result = planRenames(paths, names, path => path === "/taken");
  assert.deepEqual(result.steps, []);
  assert.match(result.problem, error);
}
