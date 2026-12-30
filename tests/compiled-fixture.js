// Build the ZX program once per Node process. Dispatching a single key or
// reading one field should not re-enter the SDK build for every assertion.
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const ziran = join(__dirname, "../../../ziran/ziran/ziran");

module.exports = function compiledFixture(name) {
  let command;
  return (...args) => {
    if (!command) {
      const dir = mkdtempSync(join(tmpdir(), `explorer-${name}-`));
      process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
      const path = join(dir, name);
      execFileSync(ziran, [
        "build", join(__dirname, `${name}-call.ts`), "--target", "native", "-o", path
      ]);
      command = path;
    }
    return JSON.parse(execFileSync(command, args, { encoding: "utf8" }));
  };
};
