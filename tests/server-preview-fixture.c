#include <zx.h>
static Value bindings;
#define previewHost(name) zx_get(bindings, name)
#define model(name) previewHost(name)
#define fileType(name) previewHost(name)
#define entryFor(item) zx_call(previewHost("serverEntry"), item)
#define currentRevision() previewHost("revision")
#include "../src/server-preview.c"

// Restore the worker between calls to the standalone fixture. The loader
// interns locations so reference comparisons survive the JSON boundary.
Value fixture(Value host, Value input) {
  bindings = host;
  previewSignal();
  Value state = zx_get(input, "state");
  if (zx_truth(state)) {
    selected = zx_get(state, "selected");
    fetching = zx_get(state, "fetching");
    operation = zx_get(state, "operation");
    reading = has(state, "reading");
    total = zx_number(zx_get(state, "total"));
    revision = zx_number(zx_get(state, "revision"));
    tileRevision = zx_number(zx_get(state, "tileRevision"));
    zx_set(tiles, "value", zx_get(state, "tiles"));
    zx_set(mounted, "value", zx_get(state, "mounted"));
  }
  Value op = zx_get(input, "op"), arg = zx_get(input, "arg"),
        result = zxv_undefined();
  if (zx_equal(op, "tickPreview"))
    result =
        tickPreview(arg, zx_get(input, "explicit"), zx_get(input, "available"));
  else if (zx_equal(op, "tickServerItems"))
    result = tickServerItems(arg, zx_get(input, "available"));
  else if (zx_equal(op, "serverThumbnail"))
    result = serverThumbnail(arg);
  else if (zx_equal(op, "serverCount"))
    result = serverCount(arg);
  else if (zx_equal(op, "serverDimensions"))
    result = serverDimensions(arg);
  else if (zx_equal(op, "previewPending"))
    result = previewPending();
  else if (zx_equal(op, "cancelPreview"))
    cancelPreview();
  state = zx_props("selected", selected, "fetching", fetching, "operation",
                   operation, "reading", zx_bool(reading), "total", total,
                   "revision", revision, "tileRevision", tileRevision);
  zx_set(state, "tiles", read(tiles));
  zx_set(state, "mounted", read(mounted));
  return zx_props("state", state, "result", result);
}
