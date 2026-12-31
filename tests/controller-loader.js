// Build the same C functions for Node's in-process provider tests. The wasm
// boundary keeps job identity, signal writes and synchronous callbacks intact.
const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
const modules = new Map();
module.exports = function controller(name, host, init, load, now = Date.now) {
  let compiled = modules.get(name);
  if (!compiled) {
    const clang = require("node:fs").existsSync("/usr/lib/llvm-19/bin/clang")
      ? "/usr/lib/llvm-19/bin/clang" : "clang";
    compiled = new WebAssembly.Module(execFileSync(clang, [
      "--target=wasm32", "-std=c99", "-nostdlib", "-Wl,--no-entry,--export-all,--export-table,--allow-undefined",
      join(__dirname, `${name}-fixture.c`), "-o", "-"
    ], { maxBuffer: 4 * 1024 * 1024 }));
    modules.set(name, compiled);
  }
  const refs = [], strings = new Map();
  function ref(value) { return value === undefined ? 0 : -refs.push(value); }
  function value(id) {
    if (id <= 0) return refs[-id - 1];
    if (!strings.has(id)) {
      const bytes = Buffer.from(api.memory.buffer);
      strings.set(id, bytes.toString("utf8", id, bytes.indexOf(0, id)));
    }
    return strings.get(id);
  }
  function invoke(op, count, address) {
    const args = Array.from(new Int32Array(api.memory.buffer, address, count), value);
    switch (value(op)) {
      case "props": {
        const object = {};
        for (let i = 0; i + 1 < count; i += 2) object[args[i]] = args[i + 1];
        return ref(object);
      }
      case "array": return ref([]);
      case "list": return ref(args);
      case "join": {
        if (args.some(v => typeof v !== "string")) throw new TypeError("join requires strings");
        return ref(args.join(""));
      }
      case "call": return ref(args[0](...args.slice(1)));
      case "method": return ref(args[0][args[1]](...args.slice(2)));
    }
    throw new Error(value(op));
  }
  const hostNames = {
    zx_command_argv: "argv",
    zx_command_env: "env",
    filesystem_request: "filesystem",
    directory_open: "openDirectory",
    directory_close: "closeDirectory",
    directory_tick: "tickDirectory",
    directory_refresh: "refreshDirectory",
    start_file_job: "startFileJob",
    step_file_job: "stepFileJob",
    cancel_file_job: "cancelFileJob",
    reverse_file_job: "reverseFileJob",
  };
  const api = new WebAssembly.Instance(compiled, { env: {
    zxv_now: now, fmin: Math.min, fmax: Math.max,
    zxv_null: () => ref(null), zxv_is_string: v => typeof value(v) === "string",
    invoke, num: ref, zx_bool: b => ref(!!b), zx_text: v => ref(String(value(v))),
    zx_truth: v => !!value(v), zx_number: v => Number(value(v)), zx_length: v => value(v).length,
    zxv_equal: (a,b) => value(a) === value(b), zxv_keys: o => ref(Object.keys(value(o))),
    get: (o,k) => ref(value(o)[value(k)]), set: (o,k,v) => { value(o)[value(k)] = value(v); },
    zx_import: (module, key) => {
      const provider = load(value(module)), field = value(key);
      if (provider === host)
        return ref((...args) => host[hostNames[field] || field](...args));
      return ref(provider[field]);
    },
    zxv_close: () => ref(host.close()),
    zxv_awaitable_react: (result, done, failed, state) => {
      const data = value(state), resolve = value(done), reject = value(failed);
      value(result).then(v => resolve(data, v), e => reject(data, e));
    },
    zx_protect: (fn, path, id) => {
      try { return ref([true, value(fn)(value(path), value(id))]); }
      catch (error) { return ref([false, error]); }
    },
    zxv_read_data: (app, key, initial) => ref(host.readData(value(app), value(key), value(initial))),
    zxv_write_data: (app, key, data) => host.writeData(value(app), value(key), value(data)),
    zxv_json_parse_safe: text => ref(host.parseJson(value(text))),
    zxv_json_stringify: data => ref(JSON.stringify(value(data))),
    zxv_is_array: data => Array.isArray(value(data)),
    zxv_value_type: data => Number(value(data) !== null && typeof value(data) === "object"),
    zxv_decode_component: name => ref(decodeURIComponent(value(name))),
    zxv_focus: id => host.focus(value(id)),
    zx_signal: initial => ref(host.signal(value(initial))),
    callback: (fn, data, bound) => {
      const prefix = bound ? [value(data)] : [];
      return ref((...args) => invokeC(api.__indirect_function_table.get(fn), [...prefix, ...args]));
    }
  }}).exports;
  let depth = 0, retained = 0;
  function invokeC(fn, args) {
    depth++;
    try {
      // Workflow tests replace providers after the store has initialized.
      if (fn === api[init] && host && args.length) {
        args[0] = new Proxy(args[0], {
          get: (bindings, key) => Object.hasOwn(host, key) ? host[key] : bindings[key]
        });
      }
      const result = fn(...args.map(ref));
      if (fn === api[init] || fn === api.initializeStore || fn === api.initializeNetwork) retained = refs.length;
      return result === undefined ? undefined : value(result);
    } finally {
      if (!--depth) refs.length = retained;
    }
  }
  return Object.fromEntries(Object.entries(api).filter(([,fn]) => typeof fn === "function")
    .map(([name,fn]) => [name, (...args) => invokeC(fn, args)]));
};
