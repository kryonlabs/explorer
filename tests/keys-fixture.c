#include <zx.h>

static Value fixture;
#define get(module, name) zx_get(fixture, name)
#include "../src/key-dispatch.h"

Value dispatchFixture(Value host, Value event) {
  fixture = host;
  return handleExplorerKey(event);
}
