const run = require("./compiled-fixture.js")("tree");
module.exports = function treeController(load, tree) {
  let state;
  const api = { branches: { value: [] }, effects: [], boxes: {} };
  function invoke(op, arg, index) {
    const store = load("./store"), prefs = load("./preferences");
    const { cwd, showHidden } = store.currentTab();
    const signals = { treeVisible: load("./navigation").treeVisible, sidebarVisible: store.sidebarVisible };
    for (const name of ["treeEmblems", "treeLines", "treeSize", "symbolicSidebar"])
      signals[name] = prefs[name];
    const directories = {}, hidden = {}, marks = {}, icons = {};
    for (const path of Object.keys(tree)) {
      directories[path] = load("ziran/namespace/directory").openDirectory(path);
      directories[path].entries = load("./model").directoryEntries(directories[path], false, "name");
      hidden[path] = load("./model").hiddenNames(path);
    }
    for (const { path, id } of api.branches.value) {
      if (prefs.treeEmblems.value) marks[path] = load("./marks").treeMark(path, id);
      icons[path] = load("./places").placeIcon(path);
    }
    const { output, effects } = run(JSON.stringify({ op, arg, index, state, signals,
      tab: { cwd, showHidden }, directories, hidden, marks, icons, boxes: api.boxes }));
    api.effects = effects;
    state = output.state;
    api.branches.value = state.rows;
    return output.result;
  }
  function bind(node) {
    if (!node?.props) return;
    for (const [name, index] of Object.entries(node.props))
      if (name.startsWith("on") && typeof index === "number")
        node.props[name] = (event) => invoke("event", event, index);
    node.children.forEach(bind);
  }
  api.tickTree = (time) => invoke("tickTree", time);
  api.treeTarget = (x, y) => invoke("treeTarget", { x, y });
  api.DirectoryTree = () => {
    const view = invoke("DirectoryTree");
    bind(view);
    return view;
  };
  return api;
};
