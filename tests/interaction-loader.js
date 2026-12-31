module.exports = () => require("./controller-loader.js")(
  "interaction", { signal: value => ({ value }) }, null, name => {
    if (name === "./list-input.c") return require("./band-loader.js");
    throw new Error(name);
  }
);
