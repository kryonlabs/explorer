const run = require("./compiled-fixture.js")("network-rules");
const call = (op, ...args) => run(JSON.stringify({ op, args }));
for (const op of ["pausable", "hasMoveHistory", "historyAction", "transferPath",
  "queuedServerLabel", "canTrashItems", "canEditServerPermissions"])
  exports[op] = (...args) => call(op, ...args);
exports.selectedLocations = ({ remote }, rows) => {
  const selected = new Set(call("selectedLocations", { remote }, rows));
  return rows.filter(item => selected.has(item.uri));
};
