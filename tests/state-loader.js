// Give each simulated window one set of C-owned signals. The JS-facing names
// are also used by the recorded input fixtures and their assertions.
const controller = require("./controller-loader.js");
const initializers = {
  "./model-state.c": "initializeModel",
  "./artwork.c": "initializeArtwork",
  "./folder-counts.c": "initializeFolderCounts",
  "./marks-controller.c": "initializeMarks",
  "./column-state.c": "columnState",
  "./preferences-state.c": "preferenceState",
  "./geometry.c": "geometryState",
  "./session.c": "reopenSignal",
  "./copy-state.c": "initializeCopyPolicy",
  "./interaction-state.c": "initializeInteractions"
};
module.exports = function stateLoader(modules, host, load, now) {
  return function state(name) {
    if (modules[name]) return modules[name];
    const init = initializers[name];
    if (init) {
      const api = modules[name] = controller(name.slice(2, -2), host, init, load, now);
      const fields = api[init]();
      if (name === "./copy-state.c") {
        modules["./copy-policy"] = { ...fields, directCopy: api.useDirectCopy,
          allowParallelCopy: api.parallelCopyAllowed };
      }
      if (name === "./interaction-state.c") {
        modules["./navigation-state"] = fields.navigation;
        modules["./devices-state"] = fields.devices;
        modules["./places"] = { PLACES: fields.places.places, sidebarPlaces: fields.places.sidebar,
          visiblePlaces: fields.places.visible, placeIcon: api.sidebarPlaceIcon, togglePlace: api.toggleSidebarPlace };
        modules["./typeahead"] = { typeaheadHint: api.prefixHint(), typeahead: api.typeaheadKey,
          resetPrefix: api.clearPrefix, expirePrefix: api.tickPrefix };
        modules["./click"] = { resetClick: api.clearClick, repeatedClick: api.clickRepeated };
      }
      return api;
    }
    if (name === "./copy-policy") state("./copy-state.c");
    if (["./navigation-state", "./devices-state", "./places", "./typeahead", "./click"].includes(name))
      state("./interaction-state.c");
    return modules[name];
  };
};
