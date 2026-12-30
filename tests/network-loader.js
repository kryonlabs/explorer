// Preserve object identity across calls, including undo callbacks into C.
const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
let moduleImage;
module.exports = function network(host) {
  const clang = require("node:fs").existsSync("/usr/lib/llvm-19/bin/clang")
    ? "/usr/lib/llvm-19/bin/clang"
    : "clang";
  moduleImage ||= new WebAssembly.Module(
    execFileSync(clang, [
      "--target=wasm32",
      "-std=c99",
      "-nostdlib",
      "-Wl,--no-entry,--export-all,--allow-undefined",
      join(__dirname, "network-fixture.c"),
      "-o",
      "-"
    ])
  );
  const refs = [undefined],
    strings = new Map();
  const ref = (x) => (x === undefined ? 0 : 1 - refs.push(x));
  function value(id) {
    if (id <= 0) return refs[-id];
    if (!strings.has(id)) {
      const bytes = Buffer.from(api.memory.buffer);
      strings.set(id, bytes.toString("utf8", id, bytes.indexOf(0, id)));
    }
    return strings.get(id);
  }
  function invoke(op, count, address) {
    const args = Array.from(new Int32Array(api.memory.buffer, address, count), value);
    switch (value(op)) {
      case "list":
        return ref([]);
      case "items":
        return ref(args);
      case "props": {
        const out = {};
        for (let i = 0; i + 1 < count; i += 2) out[args[i]] = args[i + 1];
        return ref(out);
      }
      case "join":
        return ref(args.join(""));
      case "call":
        return ref(args[0](...args.slice(1)));
      case "method":
        return ref(args[0][args[1]](...args.slice(2)));
      default:
        throw Error(value(op));
    }
  }
  const api = new WebAssembly.Instance(moduleImage, {
    env: {
      invoke,
      num: ref,
      zx_bool: (b) => ref(!!b),
      zx_text: (v) => ref(String(value(v))),
      zx_truth: (v) => !!value(v),
      zx_number: (v) => Number(value(v)),
      zx_length: (v) => value(v).length,
      zxv_equal: (a, b) => value(a) === value(b),
      zxv_keys: (o) => ref(Object.keys(value(o))),
      get: (o, k) => ref(value(o)[value(k)]),
      set: (o, k, v) => {
        value(o)[value(k)] = value(v);
      }
    }
  }).exports;
  function execute(name, args) {
    if (name === "bindNetwork") {
      // Tests change providers between requests.
      for (const key of [
        "desktopNetwork",
        "desktopCapabilities",
        "filesystem",
        "readLocations",
        "writeLocations",
        "chooseHandler",
        "focus"
      ])
        args[0][key] = (...params) => host[key](...params);
      api.bindNetwork(...args.map(ref));
      return;
    }
    const start = refs.length;
    try {
      return value(api[name](...args.map(ref)));
    } finally {
      refs.length = start;
    }
  }
  return Object.fromEntries(
    Object.keys(api)
      .filter((name) => typeof api[name] === "function")
      .map((name) => [name, (...args) => execute(name, args)])
  );
};
