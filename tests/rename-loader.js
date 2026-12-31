const run = require("./compiled-fixture.js")("rename");
for (const op of [
  "stemLength",
  "renameSelection",
  "expandedName",
  "renameRule",
  "letterStart",
  "offset",
  "ruleProblem",
  "bulkName"
]) {
  exports[op] = (...args) => run(JSON.stringify({ op, args }));
}
// Ask the provider only for free ends of chains, in planner order. Replay
// the first conflict through C to obtain its normal all-or-nothing result.
exports.planRenames = (paths, names, occupied) => {
  const request = { op: "planRenames", args: [paths, names] };
  const { plan, queries } = run(JSON.stringify(request));
  for (const path of queries)
    if (occupied(path)) return run(JSON.stringify({ ...request, taken: path })).plan;
  return plan;
};
// The compiled rename entry initializes its own Ziran RegExp bindings.
exports.bindExpressions = () => {};
