module.exports = (host, load) => require("./controller-loader.js")("network", host, "bindNetwork", load);
module.exports.initialized = (host, load) => {
  const core = module.exports(host, load);
  const { discovery, networkAction, serverPaused, serverQueue } = core.initializeNetwork();
  const { selectedLocations, queuedServerLabel, canEditServerPermissions } = load("./network-rules.c");
  return Object.assign(core, { discovery, networkAction, serverPaused, serverQueue,
    selectedLocations, queuedServerLabel, canEditServerPermissions });
};
