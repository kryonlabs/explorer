// Build the ZX program once per Node process. Dispatching a single key or
// reading one field should not re-enter the SDK build for every assertion.
const { execFileSync } = require("node:child_process");
const { mkdirSync, mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const ziran = join(__dirname, "../../../ziran/ziran/ziran");

const dirs = new Set();
process.on("exit", () => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

module.exports = function compiledFixture(name) {
  let command, root;
  return (...args) => {
    if (!command) {
      const dir = mkdtempSync(join(tmpdir(), `explorer-${name}-`));
      dirs.add(dir);
      root = join(dir, "files");
      mkdirSync(root);
      const path = join(dir, name);
      execFileSync(ziran, [
        "build", join(__dirname, `${name}-call.ts`), "--target", "native", "-o", path
      ]);
      command = path;
    }
    return JSON.parse(execFileSync(command, args, {
      encoding: "utf8", env: { ...process.env, ZX_NAMESPACE_ROOT: root }
    }));
  };
};
