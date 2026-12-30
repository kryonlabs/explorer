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
    const current = host.currentTab();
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
    } = current;
    const tab = {
      branches: current.branches?.length ? [true] : [],
      entries: showHidden ? current.entries.filter((_, i) => current.selected[i]) : [],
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
    tab.selected = tab.entries.map(() => true);
    const input = {
      op,
      host: { ...host, tabs: undefined, active: undefined },
      methods,
      history,
      tab,
      caps: host.desktopCapabilities(),
      names: showHidden && cwd.startsWith("/") ? host.hiddenNames(cwd) : {},
      ...extra
    };
    input.devices = host.savedDeviceKeys(host.hiddenDevices.value);
    if (op === "loadPreferences") {
      let saved;
      try {
        saved = JSON.parse(extra.data.preferences);
      } catch {}
      if (Array.isArray(saved?.hiddenDevices))
        input.devices = host.savedDeviceKeys(saved.hiddenDevices);
    }
    const out = run(JSON.stringify(input));
    history = out.history;
    update(host.settings, out.host.settings);
    update(host, out.host);
    let replayed = false;
    for (const [method, args] of out.effects) {
      if (method === "applyView") {
        const tabs = host.tabs.value.slice();
        tabs[host.active.value] = { ...current, ...args[0] };
        host.tabs.value = tabs;
      } else if (method === "orderPane") {
        host.tabs.value = host.tabs.value.map(host.orderResults);
      } else if (replayed && method === "write" && args[0] === "preferences") {
        // Native callbacks run synchronously. Here a preceding service call
        // (such as toggleSession) only changed the live signals during replay.
        host.write(args[0], invoke("encodePreferences"));
      } else host[method](...args);
      replayed = true;
    }
    if (op === "Preferences") bind(out.result);
    return out.result;
  }
  const core = {
    loadPreferences(bindings) {
      host = bindings;
      methods = Object.keys(host).filter((key) => typeof host[key] === "function");
      invoke("loadPreferences", {
        data: {
          preferences: host.read("preferences", "{}"),
          "split-ratio": host.read("split-ratio", "50")
        }
      });
    }
  };
  for (const name of [
    "Preferences",
    "saveSplitRatio",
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
