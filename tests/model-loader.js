const run = require("./compiled-fixture.js")("model");
module.exports = function model(host) {
  let settings;
  function invoke(op, args) {
    const missing = args.flatMap((v, i) => v === undefined ? [i] : []);
    const input = { op, args, missing, settings, now: Date.now(), responses: [] };
    // Focus and anchor follow row identity across sorts, even for duplicate names.
    if (op === "sortedEntries") {
      input.args = [args[0].map((entry, index) => ({ ...entry, index })), ...args.slice(1)];
    }
    if (op === "listDir") {
      input.directory = host.openDirectory(args[0], { hidden: args[1] });
      while (input.directory.loading) host.tickDirectory(input.directory, 0);
    }
    try {
      for (;;) {
        const { request, value } = run(JSON.stringify(input));
        if (!request) {
          if (op === "sortedEntries") return value.map(row => args[0][row.index]);
          if (op === "appendSizes") args[0].splice(0, args[0].length, ...value);
          else return value;
          return;
        }
        input.responses.push({ value: host[request.method](...request.args) });
      }
    } finally {
      if (input.directory) host.closeDirectory(input.directory);
    }
  }
  return new Proxy({}, {
    get: (_, op) => op === "bindModel" ? (bindings) => { settings = bindings; }
      : (...args) => invoke(op, args)
  });
};
