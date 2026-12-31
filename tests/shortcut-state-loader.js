const controller = require("./controller-loader.js");
module.exports = (name, host, load) => {
  const init = name === "./binding-state.c" ? "bindingSignal" : "baseCommands";
  const api = controller(name.slice(2, -2), host, init, load);
  api[init]();
  return api;
};
