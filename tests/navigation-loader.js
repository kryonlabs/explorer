const run = require("./compiled-fixture.js")("navigation");
module.exports = function navigation(load, host) {
  const parked = { value: null };
  function invoke(op, args) {
    const store = load("./store"), net = load("./network-core.c");
    const signals = { ...load("./navigation-state"), parked };
    for (const key of ["active", "tabs", "error", "status", "sidebarVisible", "dialog", "editingLocation", "busy", "queued"])
      signals[key] = store[key];
    const keys = Object.keys(signals);
    // Preserve watch handles and tab identity through the JSON boundary.
    const refs = [];
    function pack(tab) {
      const { id, cwd, anchor, searching, returnFolder, directory, remote } = tab;
      return { ref: refs.push(tab) - 1, id, cwd, anchor, searching, returnFolder,
        directory: directory && { error: directory.error, loading: directory.loading },
        remote: !!remote, entries: returnFolder ? tab.entries.map(e => ({ kind: e.kind, path: store.entryPath(tab, e) })) : [] };
    }
    function unpack(t) {
      if (Array.isArray(t)) return t.map(unpack);
      if (t?.ref === undefined) return t;
      const original = refs[t.ref];
      return original.returnFolder && !t.returnFolder ? { ...original, returnFolder: undefined } : original;
    }
    function snapshot() {
      const state = {};
      for (const key of keys) {
        let value = signals[key].value;
        if (key === "tabs") value = value.map(pack);
        if (key === "parked" && value) value = { ...value, tabs: value.tabs.map(pack) };
        state[key] = { value };
      }
      return state;
    }
    const input = { op, args, keys, state: snapshot(), answers: [], parents: store.mountedParents };
    Object.assign(input.state, { deviceBusy: load("./devices").deviceBusy, serverQueue: net.serverQueue, networkAction: net.networkAction });
    for (;;) {
      const { name, args: params, result, state } = run(JSON.stringify(input));
      for (const key of keys) {
        let value = state[key].value;
        if (key === "tabs") value = unpack(value);
        if (key === "parked") value.tabs = unpack(value.tabs);
        if (key !== "dialog" && key !== "queued" && key !== "busy") signals[key].value = value;
      }
      if (!name) return unpack(result);
      const fn = store[name] || net[name] || host[name] || load("./resident.c")[name];
      if (name === "openDialog") params[0] = { ...store.makeDialog(params[0].kind), ...params[0] };
      if (name === "closeTab" && params[0] === null) params.length = 0;
      const value = fn(...unpack(params));
      input.answers.push({ result: value?.cwd ? pack(value) : value, state: snapshot() });
    }
  }
  return new Proxy({}, { get: (_, op) => (...args) => invoke(op, args) });
};
