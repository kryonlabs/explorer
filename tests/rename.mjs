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
