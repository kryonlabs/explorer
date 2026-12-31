const run = require("./compiled-fixture.js")("drag");
exports.dispatch = input => run(JSON.stringify(input));
exports.controller = (load, host) => ({
  tickDrops() {
    const store = load("./store"), batch = load("./bulk.c");
    const signals = { dialog: store.dialog, bulkOpen: batch.bulkSignal(),
      marksOpen: load("./marks").marksOpen, imagePreview: load("./artwork").imagePreview,
      preferencesOpen: load("./preferences").preferencesOpen };
    const out = exports.dispatch({ signals, steps: [{}], caps: host.fileCapabilities(), drop: host.readDrop() });
    for (const [name, ...args] of out.effects) (batch[name] || host[name])(...args);
    if (out.error) store.error.value = out.error;
    return out.results[0];
  }
});
