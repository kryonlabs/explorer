const compiled = require("./compiled-fixture.js")("windows");
module.exports = function windows(load, host, run = compiled) {
  let saved, directory, tabs;
  function invoke(op, args) {
    if (op === "onDirectoryChanged") directory = args.shift();
    if (op === "onLocalTabsChanged") tabs = args.shift();
    const store = load("./store"), nav = load("./navigation");
    const sources = [store, nav, load("./preferences"), load("./network-core.c"),
      load("./devices"), { bulkOpen: load("./bulk.c").bulkSignal?.() }, load("./marks"), load("./artwork"),
      load("./model"), load("./resident.c"), load("./geometry"), host, { directory, tabs }];
    const lookup = key => sources.find(source => source[key] !== undefined)?.[key];
    const keys = ["busy", "queued", "deviceBusy", "serverQueue", "networkAction",
      "dialog", "preferencesOpen", "bulkOpen", "marksOpen", "imagePreview", "editingLocation",
      "context", "menuIndex", "error", "split", "activePane", "splitRatio", "confirmClose",
      "fullTitle", "titleSuffix"];
    function snapshot() {
      return Object.fromEntries(keys.map(key => {
        let value = lookup(key)?.value;
        if (key === "queued" || key === "serverQueue") value = value?.length ? [1] : [];
        if (key === "dialog") value = { kind: value.kind, value: value.value, index: value.index };
        return [key, { value }];
      }));
    }
    const input = { op, args, saved, directory: !!directory, tabs: !!tabs, keys, state: snapshot(), answers: [] };
    for (;;) {
      const { name, args: params, output, error } = run(JSON.stringify(input));
      if (!name) {
        saved = output.saved;
        if (error !== store.error.value) store.error.value = error;
        return output.result;
      }
      if (name === "openDialog") params[0] = { ...store.makeDialog(params[0].kind), ...params[0] };
      let result = (name === "tabs" ? tabs : lookup(name))(...params);
      if (name === "currentTab") result = { cwd: result.cwd };
      if (name === "paneTabs") result = result.map(({ cwd }) => ({ cwd }));
      input.answers.push({ result, state: snapshot() });
    }
  }
  return new Proxy({}, { get: (_, op) => (...args) => invoke(op, args) });
};
