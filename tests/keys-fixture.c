#include <zx.h>

static Value fixture;
#define get(module, name) zx_get(fixture, name)
#define appField(module, fn, key) zx_get(fixture, key)
#include "../src/key-dispatch.h"

Value dispatchFixture(Value host, Value event) {
  fixture = host;
  return handleExplorerKey(event);
}
