// Each in-memory Explorer owns its own signals and folder snapshots. Only
// serializable state crosses into ZX. Replay provider calls on the live store.
const run = require("./compiled-fixture.js")("preferences");

module.exports = function preferences() {
  let host, methods, history;
  function bind(node) {
    if (!node?.props) return;
    for (const key of ["onClick", "onInput"]) {
      const index = node.props[key];
      if (typeof index === "number")
        node.props[key] = (value) => invoke("event", { index, value });
    }
    node.children.forEach(bind);
  }
  function update(signals, next) {
    for (const [key, signal] of Object.entries(signals)) {
      if (
        signal &&
        Object.hasOwn(signal, "value") &&
        next[key] &&
        JSON.stringify(signal.value) !== JSON.stringify(next[key].value)
      )
        signal.value = next[key].value;
    }
  }
  function invoke(op, extra = {}) {
    const {
      id,
      cwd,
      searching,
      viewMode,
      zoom,
      zoomLevels,
      showHidden,
      sortMode,
      sortReverse
    } = host.currentTab();
    const tab = {
      id,
      cwd,
      searching,
      viewMode,
      zoom,
      zoomLevels,
      showHidden,
      sortMode,
      sortReverse
    };
    const input = {
      op,
      host,
      methods,
      history,
      tab,
      caps: host.desktopCapabilities(),
      selectedHidden: showHidden && host.selectedHidden(),
      ...extra
    };
    if (op === "encodePreferences")
      input.devices = host.savedDeviceKeys(host.hiddenDevices.value);
    if (op === "initializePreferences") {
      let saved;
      try {
        saved = JSON.parse(extra.text);
      } catch {}
      if (Array.isArray(saved?.hiddenDevices))
        input.devices = host.savedDeviceKeys(saved.hiddenDevices);
    }
    const out = run(JSON.stringify(input));
    history = out.history;
    update(host.settings, out.host.settings);
    update(host, out.host);
    for (const [method, args] of out.effects) host[method](...args);
    if (op === "Preferences") bind(out.result);
    return out.result;
  }
  const core = {
    initializePreferences(bindings, text, ratio) {
      host = bindings;
      methods = Object.keys(host).filter((key) => typeof host[key] === "function");
      invoke("initializePreferences", { text, ratio });
    }
  };
  for (const name of [
    "Preferences",
    "encodePreferences",
    "tickPreferences",
    "hasFolderSettings",
    "clearFolderSettings",
    "toggleExpandable",
    "toggleHighlights",
    "openPreferences",
    "openToolbar",
    "openShortcuts",
    "openActions"
  ])
    core[name] = () => invoke(name);
  return core;
};
