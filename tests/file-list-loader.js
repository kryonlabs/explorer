const run = require("./compiled-fixture.js")("file-list");
const dispatch = (input) => run(JSON.stringify(input));
exports.dispatch = dispatch;

// Each call runs a complete gesture in ZX. Apply its store operations to the
// in-memory Explorer used by the preferences tests, preserving the click clock.
exports.preferences = function (load, area) {
  let last = null, time = 0;
  function invoke(index, steps) {
    const store = load("./store"), prefs = load("./preferences");
    const tab = store.currentTab();
    const entries = tab.entries.map((entry) => ({
      name: entry.name, kind: entry.kind, path: store.entryPath(tab, entry)
    }));
    const out = dispatch({
      tab: { id: tab.id, cwd: tab.cwd, viewMode: tab.viewMode, focus: tab.focus, anchor: tab.anchor, selected: tab.selected, entries },
      single: prefs.singleClick.value, delay: prefs.hoverDelay.value,
      chars: prefs.compactChars.value, beside: prefs.beside.value,
      icon: store.iconSize(tab), area, list: area, cells: entries.map(() => area),
      time: time += 100, last, index, steps
    });
    last = out.last;
    for (const [operation, ...args] of out.effects) {
      if (operation === "middleOpen") load("./navigation").middleOpen(...args);
      else if (operation === "resetPrefix") load("./typeahead").resetPrefix();
      else store[operation](...args);
    }
    return out.results.at(-1);
  }
  return {
    click(index, options = {}) {
      const event = { button: 0, clientX: 5, clientY: 5, detail: 1, ...options };
      const actions = ["onPointerDown"];
      if (options.cancel) actions.push("onPointerCancel");
      actions.push("onPointerUp", "onClick");
      invoke(index, actions.map((action) => ({ action, event })));
    },
    hover(index, elapsed) {
      invoke(index, [{ action: "onPointerEnter", event: { pointerType: "mouse" } },
                     { action: "tick", elapsed }]);
    },
    compactName(event) { return invoke(-1, [{ action: "name", event }]); }
  };
};
