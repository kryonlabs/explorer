const run = require("./compiled-fixture.js")("columns");
// Keep each simulated Explorer's signal objects alive across fixture calls.
module.exports = function columns() {
  let host;
  function render(op, args) {
    function invoke(index, event) {
      const boxes = {};
      if (op === "Divider" && event) {
        const name = `explorer-files-${args[0].pane}`;
        boxes[name] = host.bounds(name);
      }
      if (op === "fitColumns" && host.automatic.value && args[1].viewMode === "list") {
        for (const field of host.layout.value) {
          if (!field.visible) continue;
          for (let i = args[2]; i < args[3]; i++) {
            const name = `explorer-width-${args[0]}-${i}-${field.id}`;
            boxes[name] = host.bounds(name);
          }
        }
      }
      const out = run(JSON.stringify({ op, args, index, event, host, boxes }));
      if (index !== undefined || op === "fitColumns") {
        for (const name of ["layout", "editing", "fitted", "automatic"])
          host[name].value = out.host[name].value;
        host.folders = out.host.folders;
        host.drag = out.drag;
        for (const [method, ...values] of out.effects) host[method](...values);
      }
      return out.result;
    }
    function bind(node) {
      if (!node?.props) return;
      for (const [name, index] of Object.entries(node.props)) {
        if (name.startsWith("on") && typeof index === "number")
          node.props[name] = (event) => invoke(index, event);
      }
      node.children.forEach(bind);
    }
    const result = invoke();
    bind(result);
    return result;
  }
  const api = {
    initializeColumns(bindings) {
      host = bindings;
    }
  };
  for (const op of [
    "ColumnEditor",
    "Divider",
    "columnLabel",
    "fitColumns",
    "measureId"
  ])
    api[op] = (...args) => render(op, args);
  return api;
};
