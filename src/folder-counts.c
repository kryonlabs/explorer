#include "controller.h"
#include "entry-revision.h"
#define fs(request)                                                            \
  call(zx_import("ziran/namespace/filesystem.c", "filesystem_request"), request)
#define store(name) zx_import("./store-core.c", name)
static Value panes;
void initializeFolderCounts(void) { panes = listOf(object(), object()); }
static void cancel(Value row) {
  if (zx_truth(row) && zx_truth(get(row, "cursor"))) {
    fs(props("action", str("close"), "handle", get(row, "cursor")));
    set(row, "cursor", num(0));
  }
}
void clearCounts(Value pane) {
  Value state = get(panes, pane);
  if (!zx_truth(get(state, "rows")))
    return;
  cancel(get(state, "active"));
  set(panes, pane, object());
}
Value folderLabel(Value pane, Value path, Value revision) {
  Value rows = get(get(panes, pane), "rows"),
        row = zx_truth(rows) ? get(rows, path) : zxv_undefined();
  return zx_truth(row) && zxv_equal(get(row, "revision"), revision)
             ? get(row, "label")
             : str("");
}
// Each pane owns at most one cursor. Keep counting that row while it remains
// visible.
Value tickCounts(Value pane, Value tab, Value first, Value end, Value local,
                 Value server) {
  Value state = get(panes, pane), old = get(state, "rows"), rows = object(),
        entries = get(tab, "entries"), pending = zxv_undefined(),
        active = get(state, "active"), started = zxv_undefined();
  for (int i = zx_number(first); i < zx_number(end) && i < zx_length(entries);
       i++) {
    Value entry = get(entries, num(i));
    if (!zxv_equal(get(entry, "kind"), str("dir")) ||
        zx_truth(get(entry, "link")))
      continue;
    Value path = call(store("entryPath"), tab, entry);
    if (zx_truth(call(store("serverPath"), path))
            ? !zx_truth(server)
            : (!zxv_equal(local, zxv_undefined()) && !zx_truth(local)))
      continue;
    Value rev = entryRevision(entry),
          row = zx_truth(old) ? get(old, path) : zxv_undefined();
    if (!zx_truth(row) || !zxv_equal(get(row, "revision"), rev))
      row = props("revision", rev, "total", num(0), "label", str(""), "path",
                  path);
    set(rows, path, row);
    if (zx_truth(get(row, "cursor")))
      started = row;
    if (!zx_truth(pending) && !zx_truth(get(row, "done")))
      pending = row;
  }
  if (!zxv_equal(active, started))
    cancel(active);
  set(state, "rows", rows);
  set(state, "active", zxv_undefined());
  Value row = zx_truth(started) ? started : pending;
  if (!zx_truth(row))
    return zx_bool(0);
  Value cursor = get(row, "cursor"),
        page = fs(zx_truth(cursor)
                      ? props("action", str("next"), "handle", cursor)
                      : props("action", str("list"), "path", get(row, "path")));
  if (!zx_truth(get(page, "ok"))) {
    cancel(row);
    set(row, "done", zx_bool(1));
    return zx_bool(0);
  }
  Value batch = get(page, "entries");
  double total =
      zx_number(get(row, "total")) + (zx_truth(batch) ? zx_length(batch) : 0);
  set(row, "total", num(total));
  set(row, "cursor", get(page, "cursor"));
  if (zx_truth(get(row, "cursor"))) {
    set(state, "active", row);
    return zx_bool(0);
  }
  set(row, "done", zx_bool(1));
  set(row, "label",
      join(zx_text(num(total)), total == 1 ? str(" item") : str(" items")));
  return zx_bool(1);
}
