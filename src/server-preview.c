#include "desktop-client.h"
#include <zx.h>

#ifndef previewHost
#define model(name) zx_import("./model.c", name)
#define fileType(name) zx_import("./file-type.c", name)
#define entryFor(item)                                                         \
  zx_call(zx_import("./network-entry.c", "serverEntry"), item)
#define previewHost(name) desktopOperation(name)
#define currentRevision()                                                      \
  zx_get(                                                                      \
      zx_call(zx_import("./store-core.c", "storeValue"), "networkRevision"),   \
      "value")
#endif
#define read(signal) zx_get(signal, "value")
#define has(obj, key) zx_truth(zx_get(obj, key))
#define request(args) zx_call(previewHost("desktopNetwork"), args)

static Value mounted, tiles, selected, fetching, operation;
static int initialized, reading;
static double revision = -1, tileRevision = -1, total;

Value previewSignal(void) {
  if (!initialized) {
    initialized = 1;
    mounted = zx_signal(zx_props("uri", ""));
    tiles = zx_signal(zx_array());
    selected = fetching = zxv_undefined();
    operation = zx("");
  }
  return mounted;
}
Value previewPending(void) { return zx_bool(reading || zx_truth(fetching)); }
static void releaseImage(Value owner) {
  Value image = zx_get(owner, "image");
  if (!zxv_equal(image, zxv_undefined()))
    zx_call(previewHost("desktopRequest"),
            zx_props("op", "release", "image", image));
}
void cancelPreview(void) {
  if (reading || zx_truth(fetching))
    request(zx_props("op", "cancelNetwork"));
  fetching = zxv_undefined();
  reading = 0;
  releaseImage(read(mounted));
  if (zx_truth(selected))
    zx_set(mounted, "value", zx_props("uri", ""));
  selected = zxv_undefined();
}
static Value dimensions(Value response) {
  Value width = zx_get(response, "sourceWidth"),
        height = zx_get(response, "sourceHeight");
  return zx_truth(width) && zx_truth(height)
             ? zx_join(zx_text(width), " × ", zx_text(height), " px")
             : zx("");
}
static Value previewOp(Value entry, Value explicitPreview) {
  if (!zx_truth(entry))
    return zx("");
  if (zx_equal(zx_call(fileType("entryType"), entry),
               "Image") &&
      (zx_truth(explicitPreview) ||
       zx_truth(zx_call(model("showThumbnail"), entry))))
    return zx("previewImage");
  if (zx_truth(explicitPreview) ||
      zx_truth(zx_call(fileType("isTextEntry"), entry)))
    return zx("previewText");
  return zx("");
}
// Selection previews and visible tiles share the desktop provider's single
// worker.
Value tickPreview(Value item, Value explicitPreview, Value available) {
  Value entry =
      zx_truth(item) && has(item, "file") ? entryFor(item) : zx_null();
  Value op = previewOp(entry, explicitPreview);
  if (!zx_truth(op)) {
    int changed = zx_truth(selected);
    if (changed)
      cancelPreview();
    return zx_bool(changed);
  }
  double current = zx_number(currentRevision());
  if (!zxv_equal(item, selected) || revision != current ||
      !zxv_equal(operation, op)) {
    int interrupted = zx_truth(fetching);
    cancelPreview();
    if (interrupted)
      return zx_bool(1);
  }
  if (!reading && (!zx_truth(available) || zx_truth(selected)))
    return zx_bool(0);
  selected = item;
  operation = op;
  revision = current;
  Value uri = zx_get(item, "uri");
  if (zx_number(zx_get(entry, "size")) >
      (zx_equal(op, "previewImage") ? 33554432 : 65536)) {
    zx_set(
        mounted, "value",
        zx_props("uri", uri, "error", "File exceeds the preview size limit"));
    return zx_bool(1);
  }
  Value response = request(reading ? zx_props("op", "pollNetwork")
                                   : zx_props("op", op, "uri", uri));
  reading = has(response, "ok") && has(response, "pending");
  if (reading)
    return zx_bool(0);
  Value result = zx_props("uri", uri);
  if (!has(response, "ok"))
    zx_set(result, "error", zx_get(response, "message"));
  else {
    zx_set(result, "text", zx_get(response, "text"));
    zx_set(result, "image", zx_get(response, "image"));
    zx_set(result, "dimensions", dimensions(response));
  }
  zx_set(mounted, "value", result);
  return zx_bool(1);
}
static Value tileFor(Value list, Value item) {
  for (int i = 0; i < zx_length(list); i++) {
    Value tile = zx_get(list, i);
    if (zxv_equal(zx_get(tile, "item"), item))
      return tile;
  }
  return zxv_undefined();
}
Value serverCount(Value item) {
  Value tile = tileFor(read(tiles), item);
  if (!zx_truth(tile))
    return zx("");
  Value count = zx_get(tile, "count");
  if (zxv_equal(count, zxv_undefined()))
    return zx("");
  return zx_join(zx_text(count), zx_number(count) == 1 ? " item" : " items");
}
Value serverThumbnail(Value item) {
  Value tile = tileFor(read(tiles), item);
  return zx_truth(tile) ? zx_get(tile, "image") : zxv_undefined();
}
Value serverDimensions(Value item) {
  double current = zx_number(currentRevision());
  if (zxv_equal(selected, item) && revision == current &&
      has(read(mounted), "dimensions"))
    return zx_get(read(mounted), "dimensions");
  if (tileRevision == current) {
    Value tile = tileFor(read(tiles), item);
    if (zx_truth(tile) && has(tile, "dimensions"))
      return zx_get(tile, "dimensions");
  }
  return zx("");
}
static int visibleItem(Value visible, Value item) {
  return zx_number(zx_method(visible, "indexOf", item)) >= 0;
}
static Value nextTile(Value visible, Value kept) {
  if (zx_truth(fetching))
    return fetching;
  for (int i = 0; i < zx_length(visible); i++) {
    Value item = zx_get(visible, i);
    if (!zx_truth(tileFor(kept, item)))
      return item;
  }
  return zxv_undefined();
}
// Remember failed requests until the item leaves the viewport or is refreshed.
static int fetchTile(Value item, Value kept) {
  int file = has(item, "file");
  Value args;
  if (zx_truth(fetching))
    args = zx_props("op", "pollNetwork");
  else {
    total = 0;
    args = zx_props("op", file ? "previewImage" : "browseMounted", "uri",
                    zx_get(item, "uri"));
    if (!file)
      zx_set(args, "pageSize", 512);
  }
  Value response = request(args);
  int ok = has(response, "ok");
  if (ok && !file && has(response, "locations"))
    total += zx_length(zx_get(response, "locations"));
  if (ok && has(response, "pending")) {
    fetching = item;
    return 0;
  }
  fetching = zxv_undefined();
  Value tile = zx_props("item", item);
  if (ok) {
    if (!file)
      zx_set(tile, "count", total);
    zx_set(tile, "image", zx_get(response, "image"));
    zx_set(tile, "dimensions", dimensions(response));
  }
  zx_method(kept, "push", tile);
  return 1;
}
Value tickServerItems(Value visible, Value available) {
  double current = zx_number(currentRevision());
  int fresh = tileRevision == current, idle = zx_truth(available);
  tileRevision = current;
  if (zx_truth(fetching) && (!fresh || !visibleItem(visible, fetching))) {
    request(zx_props("op", "cancelNetwork"));
    fetching = zxv_undefined();
    idle = 0;
  }
  Value old = read(tiles);
  if (!zx_length(old) && !zx_length(visible))
    return zx_bool(0);
  Value kept = zx_array();
  for (int i = 0; i < zx_length(old); i++) {
    Value tile = zx_get(old, i);
    if (fresh && visibleItem(visible, zx_get(tile, "item")))
      zx_method(kept, "push", tile);
    else
      releaseImage(tile);
  }
  int changed = zx_length(kept) != zx_length(old);
  if (!reading && (zx_truth(fetching) || idle)) {
    Value next = nextTile(visible, kept);
    if (zx_truth(next))
      changed |= fetchTile(next, kept);
  }
  if (changed)
    zx_set(tiles, "value", kept);
  return zx_bool(changed);
}
