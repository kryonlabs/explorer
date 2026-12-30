// Each in-memory Explorer owns its own signals and folder snapshots. Only
// serializable state crosses into ZX. Replay provider calls on the live store.
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const ziran = join(__dirname, "../../../ziran/ziran/ziran");
const dir = mkdtempSync(join(tmpdir(), "explorer-preferences-"));
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
const image = join(dir, "preferences.zx");
execFileSync(ziran, [
  "build",
  join(__dirname, "preferences-call.ts"),
  "--target",
  "zx",
  "-o",
  image
]);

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
    const out = JSON.parse(
      execFileSync(ziran, ["run", image, "--", JSON.stringify(input)], {
        encoding: "utf8"
      })
    );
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
