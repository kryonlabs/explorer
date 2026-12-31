#include <zx.h>

void output(Value line) { zxv_print(line); }

static Value decode(Value name) { return zxv_decode_component(name); }
Value decodeName(Value name) {
  Value result = zx_protect(zxv_callback(decode), name);
  return zx_truth(zx_get(result, 0)) ? zx_get(result, 1) : zxv_undefined();
}

Value absolute(Value path) {
  Value resolve = zx_call(zx_import("ziran/process/path.c", "zx_path_resolver"));
  Value result = zx_protect(resolve, path);
  return zx_truth(zx_get(result, 0)) ? zx_get(result, 1) : zx("");
}

// Geometry and startup must agree about filenames after the option separator.
Value bulkArguments(Value args) {
  for (int i = 1; i < zx_length(args); i++) {
    Value word = zx_get(args, i);
    if (zxv_equal(word, zx("--"))) break;
    if (zxv_equal(word, zx("-B")) || zxv_equal(word, zx("--bulk-rename")))
      return zx_bool(1);
  }
  return zx_bool(0);
}
