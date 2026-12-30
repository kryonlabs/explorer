#include <zx.h>
static Value provider;
#define binding(module, name) zx_get(provider, name)
#include "../src/startup.c"

Value fixture(Value bindings, Value input) {
  provider = bindings;
  initialize();
  opening = zx_get(input, "opening");
  Value result = has(input, "start") ? startExplorer() : tickStartup();
  return zx_props("result", result, "opening", opening, "error",
                  state("error"));
}
