#include <zx.h>
static Value host;
#define get(module, name) zx_get(host, name)
#define appField(module, fn, key) zx_get(host, key)
#define bounds(id) zx_call(get("ziran", "bounds"), id)
#undef zxv_now
#define zxv_now() zx_number(zx_call(get("ziran", "now")))
#define zxv_focus(id) zx_set(host, "focused", id)
#include "../src/file-list.c"

// Dispatch through the event table used by the list and its cells.
Value fixture(Value provider, int index, Value action, Value event) {
  host = provider;
  if (zx_equal(action, "name"))
    return compactName(event);
  if (zx_equal(action, "tick"))
    tickFileList(0);
  else
    zx_call(zx_get(handlers(0, index), action), event);
  return zx_props("tab", current(), "outline", read(outlineSignal()), "layout",
                  compactAt(0), "focused", zx_get(host, "focused"));
}
