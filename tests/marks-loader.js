const run = require("./compiled-fixture.js")("marks");
for (const op of [
  "decodeMarks",
  "lookupMark",
  "markStyle",
  "emblemText",
  "beginMarks",
  "mergeMarks"
]) {
  exports[op] = (...args) => run(JSON.stringify({ op, args })).result;
}
exports.badgeBatch = (...args) => {
  const { cache, paths } = run(JSON.stringify({ op: "badgeBatch", args })).result;
  Object.assign(args[0], cache);
  return paths;
};
exports.marksView = (host) => {
  function invoke(index, event) {
    const out = run(
      JSON.stringify({ op: "marksView", draft: host.draft, index, event })
    );
    if (index !== undefined) {
      Object.assign(host.draft, out.draft);
      for (const effect of out.effects) host[effect]();
    }
    return out.result;
  }
  function bind(node) {
    if (!node?.props) return;
    for (const name of ["onClick", "onInput", "onCancel"]) {
      const index = node.props[name];
      if (typeof index === "number") node.props[name] = (event) => invoke(index, event);
    }
    node.children.forEach(bind);
  }
  const tree = invoke();
  bind(tree);
  return tree;
};
