#include <zx.h>
static Value provider;
#define binding(module, name) zx_get(provider, name)
#define desktopOperation(name) binding("ziran/desktop/client.c", name)
#define desktopCapabilitiesFn() desktopOperation("desktopCapabilities")
#define appField(module, fn, key) zx_get(provider, key)
#include "../src/startup.c"

Value fixture(Value bindings, Value input) {
  provider = bindings;
  initialize();
  opening = zx_get(input, "opening");
  Value result = has(input, "start") ? startExplorer() : tickStartup();
  return zx_props("result", result, "opening", opening, "error",
                  state("error"));
}
