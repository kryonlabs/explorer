// Keep native directory snapshots in the store. Only the pending mount and
// its current page cross the compiled fixture boundary between ticks.
const run = require("./compiled-fixture.js")("startup");
module.exports = function startup(load, host) {
  let opening;
  function invoke(start) {
    const store = load("./store");
    const embedded = start && load("./windows.c").startLocalTabs();
    const { id, cwd, searching, showHidden, directory } = store.currentTab();
    const out = run(
      JSON.stringify({
        start,
        embedded,
        opening,
        args: start && !embedded ? host.argv() : [],
        tab: { id, cwd, searching, showHidden, directory }
      })
    );
    opening = out.opening;
    for (const [name, ...args] of out.effects) {
      if (name === "reload") store.reload();
      if (name === "enterLocation") load("./devices").enterLocation(...args, opening);
      if (name === "openBulkRenamer") load("./bulk.c").openBulkRenamer(...args);
    }
    if (out.error) store.error.value = out.error;
    return out.result;
  }
  return { startExplorer: () => invoke(true), tickStartup: () => invoke(false) };
};
