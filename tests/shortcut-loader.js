// The Node provider fixtures call the same compiled ZX functions as Explorer.
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const ziran = join(__dirname, "../../../ziran/ziran/ziran");
let image;
function invoke(name, args) {
  if (!image) {
    const dir = mkdtempSync(join(tmpdir(), "explorer-shortcuts-"));
    process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
    image = join(dir, "shortcuts.zx");
    execFileSync(ziran, [
      "build",
      join(__dirname, "shortcut-call.ts"),
      "--target",
      "zx",
      "-o",
      image
    ]);
  }
  return JSON.parse(
    execFileSync(ziran, ["run", image, "--", name, JSON.stringify(args)], {
      encoding: "utf8"
    })
  );
}
module.exports = new Proxy(
  {},
  {
    get:
      (_, name) =>
      (...args) =>
        invoke(name, args)
  }
);
