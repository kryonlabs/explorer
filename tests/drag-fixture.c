#include <zx.h>
static Value host;
#define get(module, name) zx_get(host, name)
#define appField(module, fn, key) zx_get(host, key)
#define bounds(id) zx_get(zx_get(host, "boxes"), id)
#include "../src/drag.c"

Value fixture(Value provider, Value steps) {
  host = provider;
  Value results = zx_array();
  for (int i = 0; i < zx_length(steps); i++) {
    Value e = zx_get(steps, i), op = zx_get(e, "op");
    if (zx_equal(op, "down"))
      beginDrag(0, num(e, "index"), e);
    else if (zx_equal(op, "move"))
      zx_method(results, "push", moveDrag(e));
    else if (zx_equal(op, "up"))
      zx_method(results, "push", endDrag());
    else
      zx_method(results, "push", tickDrops());
  }
  return results;
}
