const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
const ziran = join(__dirname, "../../../ziran/ziran/ziran");
const fixture = fs.mkdtempSync(
  join(require("node:os").tmpdir(), "explorer-band-"),
);
process.on("exit", () => fs.rmSync(fixture, { recursive: true, force: true }));
const image = join(fixture, "band.zx");
execFileSync(ziran, [
  "build",
  join(__dirname, "band-call.ts"),
  "--target",
  "zx",
  "-o",
  image,
]);
function call(input) {
  return JSON.parse(
    execFileSync(ziran, ["run", image, "--", JSON.stringify(input)], {
      encoding: "utf8",
    }),
  );
}
module.exports = {
  detailText: (...args) => call({ op: "detailText", args }),
  columnDefaults: (...args) => call({ op: "columnDefaults", args }),
  decodeColumns: (...args) => call({ op: "decodeColumns", args }),
  columnLayout: (...args) => call({ op: "columnLayout", args }),
  editColumn: (...args) => call({ op: "editColumn", args }),
  dragColumns: (...args) => call({ op: "dragColumns", args }),

  compactWheelTarget: (...args) => call({ op: "wheel", args }),
  listMetrics: (...args) => call({ op: "metrics", args }),
  compactMetrics: (...args) => call({ op: "compact", args }),
  listKeyAction: (...args) => call({ op: "keyAction", args }),
  listClick: (...args) => call({ op: "click", args }),
  prefixExpired(state, { id, cwd, searchQuery }, blocked, now) {
    return call({ op: "expired", args: [state, { id, cwd, searchQuery }, blocked, now] });
  },
  prefixKey(state, { id, cwd, searchQuery }, event, rows, focus, now) {
    return call({ op: "prefix", args: [state, { id, cwd, searchQuery }, event, rows, focus, now] });
  },
  localSelection({ selected, focus, anchor, viewMode }, ...args) {
    return call({ op: "local", args: [{ selected, focus, anchor, viewMode }, ...args] });
  },
  remoteSelection(rows, ...args) {
    return call({ op: "remote", args: [rows.map(({ uri }) => ({ uri })), ...args] });
  },
  bandEndpoint: (...args) => call({ op: "endpoint", args }),
  bandScrollTarget: (...args) => call({ op: "scroll", args }),
  bandRowsMatch: (...args) => call({ op: "match", args }),
  bandSelection(grid, start, end, initial, ctrl, shift) {
    const hits = initial.map((_, i) =>
      grid.hit(
        i,
        Math.min(start.x, end.x),
        Math.min(start.y, end.y),
        Math.abs(end.x - start.x) + 1,
        Math.abs(end.y - start.y) + 1,
      ),
    );
    return call({ grid, start, end, initial, ctrl, shift, hits });
  },
};
