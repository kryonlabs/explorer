const run = require("./compiled-fixture.js")("location");
module.exports = function location(load, tree) {
  const store = load("./store");
  const api = { suggestions: { value: [] }, highlighted: { value: -1 } };
  let previous;
  function invoke(op, arg) {
    const { cwd, showHidden } = store.currentTab();
    const parents = store.mountedParents;
    const listings = {}, directories = {}, hidden = {}, paths = {};
    for (const uri of Object.keys(parents))
      listings[uri] = load("./network-core.c").networkListing(uri);
    for (const path of Object.keys(tree)) {
      directories[path] = load("ziran/namespace/directory").openDirectory(path);
      hidden[path] = load("./model").hiddenNames(path);
    }
    const text = typeof arg === "string" ? arg : store.locationText.value;
    const query = load("./completion.c").completionRequest(text, cwd, parents, showHidden);
    for (const path of [text, query.prefix, ...api.suggestions.value])
      paths[path] = store.resolvePath(cwd, path);
    const signals = {};
    for (const key of ["editingLocation", "locationText", "error"]) signals[key] = store[key];
    const out = run(JSON.stringify({ op, arg, previous, signals, parents, listings,
      directories, hidden, paths, tab: { cwd, showHidden } }));
    previous = out.state;
    for (const key of Object.keys(signals)) signals[key].value = out.signals[key].value;
    api.suggestions.value = previous.suggestions;
    api.highlighted.value = previous.highlighted;
    for (const [module, name, ...args] of out.effects) load(module)[name](...args);
    return previous.result;
  }
  for (const op of ["updateLocation", "tickLocation", "locationKey", "clearLocation", "acceptLocation"])
    api[op] = (arg) => invoke(op, arg);
  return api;
};
