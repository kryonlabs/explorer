const run = require("./compiled-fixture.js")("bulk");
module.exports = function bulk() {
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
        for (const path of state.paths) sources[path] = host.serverRenamePath(path);
      const out = run(JSON.stringify({ state, index, event, trash, sources }));
      if (index !== undefined) {
        Object.assign(state, out.state);
        for (const args of out.effects) host.effect(...args);
        host.refresh();
      }
      return out.result;
    }
    function bind(node) {
      if (!node?.props) return;
      for (const name of ["onClick", "onInput", "onKeyDown", "onCancel"]) {
        const index = node.props[name];
        if (typeof index === "number")
          node.props[name] = (event) => invoke(index, event);
      }
      node.children.forEach(bind);
    }
    const tree = invoke();
    bind(tree);
    return tree;
  }
  return { batchView: render, pickerView: render };
};
