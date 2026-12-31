module.exports = (host, load) => require("./controller-loader.js")(
  "store", host, "bindStore",
  name => name === "./sidebar-labels.c" ? { sidebarLabel: key => key } : load(name)
);
