import assert from "node:assert/strict";
import { expandedName, bulkName, renameRule, ruleProblem } from "../src/rename.ts";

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
import { dateText } from "../src/rename.ts";
assert.equal(
  dateText("%Y-%m-%d_%H%M%S-%%-%y", {
    year: 2026,
    month: 3,
    day: 4,
    hour: 9,
    minute: 8,
    second: 7
  }),
  "2026-03-04_090807-%-26"
);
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
