const run = require("./compiled-fixture.js")("band");
const call = (input) => run(JSON.stringify(input));
module.exports = {
  normalize: (...args) => call({ op: "normalize", args }),
  isNetworkPath: (...args) => call({ op: "isNetworkPath", args }),
  virtualLabel: (...args) => call({ op: "virtualLabel", args }),
  breadcrumbTrail: (...args) => call({ op: "breadcrumbTrail", args }),
  resolveLocation: (...args) => call({ op: "resolveLocation", args }),
  visitHistory: (...args) => call({ op: "visitHistory", args }),
  historyStep: (...args) => call({ op: "historyStep", args }),
  completionRequest: (...args) => call({ op: "completionRequest", args }),
  serverMatches: (...args) => call({ op: "serverMatches", args }),
  matchNames: (...args) => call({ op: "matchNames", args }),
  browseMatches: (...args) => call({ op: "browseMatches", args }),
  restoreSize: (...args) => call({ op: "restoreSize", args }),
  resizeWindow: (...args) => call({ op: "resizeWindow", args }),
  restoredSidebar: (...args) => call({ op: "restoredSidebar", args }),
  sidebarLimit: (...args) => call({ op: "sidebarLimit", args }),

  extension: (...args) => call({ op: "extension", args }),
  entryType: (...args) => call({ op: "entryType", args }),
  isTextEntry: (...args) => call({ op: "isTextEntry", args }),
  networkIcon: (...args) => call({ op: "networkIcon", args }),
  serverEntry: (...args) => call({ op: "serverEntry", args }),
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
