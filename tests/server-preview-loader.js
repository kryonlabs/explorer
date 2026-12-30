const run = require("./compiled-fixture.js")("server-preview");

module.exports = function previewController(load, host) {
  const mounted = host.signal({ uri: "" });
  const items = [];
  let state;
  function identify(item) {
    if (!item) return -1;
    const id = items.indexOf(item);
    if (id >= 0) return id;
    return items.push(item) - 1;
  }
  function invoke(op, item, available, explicit) {
    const model = load("./model");
    const arg = Array.isArray(item) ? item.map(identify) : identify(item);
    const input = { op, arg, available, explicit, items, state, responses: [],
      revision: load("./store").networkRevision.value,
      thumbnails: model.thumbnails.value, limit: model.thumbnailLimit.value };
    // Replay the same transition with each actual provider response. Only
    // dispatch new requests, including cancellation and handle releases.
    for (;;) {
      const output = run(JSON.stringify(input));
      const call = output.calls[input.responses.length];
      if (!call) {
        state = output.state;
        mounted.value = state.mounted;
        return output.result;
      }
      input.responses.push(host[call.name](call.args));
    }
  }
  return {
    previewSignal: () => mounted,
    previewPending: () => invoke("previewPending"),
    cancelPreview: () => invoke("cancelPreview"),
    tickPreview: (item, explicit, available) => invoke("tickPreview", item, available, explicit),
    tickServerItems: (items, available) => invoke("tickServerItems", items, available),
    serverCount: (item) => invoke("serverCount", item),
    serverThumbnail: (item) => invoke("serverThumbnail", item),
    serverDimensions: (item) => invoke("serverDimensions", item)
  };
};
