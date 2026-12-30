const run = require("./compiled-fixture.js")("bulk");
module.exports = function bulk(load, tree) {
  function render(host) {
    const { state } = host;
    function invoke(index, event) {
      const trash = state.picker
        ? state.visible
            .map((item) => item.path)
            .filter((path) => host.isTrashPath(path))
        : [];
      const sources = {};
      if (state.server)
        for (const path of state.paths)
          sources[path] = host.serverRenamePath(path);
      const out = run(JSON.stringify({ state, index, event, trash, sources }));
      if (index !== undefined) {
        Object.assign(state, out.state);
        for (const args of out.effects) host.effect(...args);
        host.refresh();
      }
      return out.result;
    }
    const tree = invoke();
    bind(tree, invoke);
    return tree;
  }
  function bind(node, invoke) {
    if (!node?.props) return;
    for (const name of ["onClick", "onInput", "onKeyDown", "onCancel"]) {
      const index = node.props[name];
      if (typeof index === "number")
        node.props[name] = (event) => invoke(index, event);
    }
    node.children.forEach((child) => bind(child, invoke));
  }
  const opened = { value: false };
  let previous;
  function invoke(op, arg, server, index, event) {
    const store = load("./store"),
      host = load("ziran");
    const { cwd, showHidden } = store.currentTab();
    const input = {
      op,
      arg: op === "BulkPicker" ? undefined : arg,
      server,
      index,
      event,
      previous,
      tree,
      tab: { cwd, showHidden },
      inTrash: store.isTrash(),
      last: host.readData("explorer", "last-renamer", "Number"),
      trash: Object.keys(tree).filter(store.isTrashPath),
      stats: {}
    };
    // Only ask the simulated filesystem for paths the controller actually stats.
    for (;;) {
      const out = run(JSON.stringify(input));
      const missing = out.effects.find(
        ([kind, path]) => kind === "stat" && !(path in input.stats)
      );
      if (missing) {
        input.stats[missing[1]] = host.filesystem({
          action: "stat",
          path: missing[1]
        });
        continue;
      }
      const { result, ...snapshot } = out.result;
      previous = snapshot;
      opened.value = snapshot.open;
      for (const [kind, items] of out.effects)
        if (kind === "add") arg.add(items);
      bind(result, (id, e) => invoke(op, arg, server, id, e));
      return result;
    }
  }
  const api = {
    batchView: render,
    pickerView: render,
    bulkSignal: () => opened,
    pickingFiles: () => !!previous?.listing
  };
  for (const op of [
    "bulkKey",
    "BulkRenamer",
    "BulkPicker",
    "openBulkRenamer",
    "chooseFiles",
    "closePicker",
    "addBatchPaths"
  ])
    api[op] = (arg, server) => invoke(op, arg, server);
  return api;
};
