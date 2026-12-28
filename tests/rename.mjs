import assert from "node:assert/strict";
import { expandedName } from "../src/rename.ts";

assert.equal(
  expandedName("{n}-{#}{e}", "archive.tar.gz", false, 12),
  "archive.tar-12.gz"
);
assert.equal(expandedName("{n}-{#}{e}", ".profile", false, 1), ".profile-1");
assert.equal(expandedName("{n}-{#}{e}", "my.dir", true, 2), "my.dir-2");
assert.equal(expandedName("{n}{e}", "{#}.jpg", false, 8), "{#}.jpg");
assert.equal(expandedName("{N}-{l}{e}", "Sample.Txt", false, 1), "SAMPLE-sample.Txt");
assert.equal(expandedName("photo-{#}{e}", "a.jpg", false, 1), "photo-1.jpg");
