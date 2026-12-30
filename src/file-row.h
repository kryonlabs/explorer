#include <zx.h>

// Virtual rows and their cells must agree on identity, focus and artwork.
static Value rowId(int pane, int index) {
  return zx_join("explorer-entry-", zx_text(pane), "-", zx_text(index));
}
static Value entryKey(Value entry, Value path) {
  Value id = zx_get(entry, "id");
  return zx_join(zxv_equal(id, zxv_undefined()) ? zx("") : id, ":", path);
}
static Value artworkPath(Value entry, Value path) {
  Value target = zx_get(entry, "targetPath");
  return zx_truth(target) ? target : path;
}
static Value artworkRevision(Value entry) {
  if (zx_truth(zx_get(entry, "targetRevision")))
    return zx_get(entry, "targetRevision");
  Value revision = zx_get(entry, "revision");
  return zxv_equal(revision, zxv_undefined())
             ? zx_text(zx_get(entry, "modified"))
             : revision;
}
