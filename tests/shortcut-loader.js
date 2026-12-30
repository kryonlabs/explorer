const run = require("./compiled-fixture.js")("shortcut");
function invoke(name, args) {
  return run(name, JSON.stringify(args));
}
module.exports = new Proxy(
  {},
  {
    get:
      (_, name) =>
      (...args) =>
        invoke(name, args)
  }
);
