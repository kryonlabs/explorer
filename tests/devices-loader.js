const compiled = require("./compiled-fixture.js")("devices");
module.exports = function devices(load, host, run = compiled) {
  let saved, connection;
  function invoke(op, args) {
    const store = load("./store"), devices = load("./devices-state");
    const signals = { ...devices };
    for (const key of ["error", "status", "locationText", "busy", "linkedAddress"])
      signals[key] = store[key];
    const { id, cwd } = store.currentTab();
    const { COMPUTER, NETWORK, mountedParents, networkNames } = store;
    const input = { op, args, saved, tab: { id, cwd }, responses: [],
      state: { COMPUTER, NETWORK, mountedParents, networkNames } };
    for (const [key, signal] of Object.entries(signals))
      input.state[key] = { value: signal.value };
    // Replay with one additional provider response at a time. Dispatch each
    // effect exactly once, even when polling also refreshes both inventories.
    for (;;) {
      const { output, calls, state, target, connection: completed } = run(JSON.stringify(input));
      const call = calls[input.responses.length];
      if (call) {
        const fn = host[call.name] || store[call.name] || load("./locations.c")[call.name] || load("./model")[call.name];
        input.responses.push(fn(...call.args));
        continue;
      }
      for (const [key, signal] of Object.entries(signals)) {
        const next = state[key].value;
        if (JSON.stringify(next) !== JSON.stringify(input.state[key].value)) signal.value = next;
      }
      Object.assign(mountedParents, state.mountedParents);
      Object.assign(networkNames, state.networkNames);
      if (completed && connection) Object.assign(connection, completed);
      if (target) Object.assign(args[2], target);
      saved = output.saved;
      connection = saved.connection && (connection || args[2]);
      return output.result;
    }
  }
  return new Proxy({}, { get: (_, op) => (...args) => invoke(op, args) });
};
