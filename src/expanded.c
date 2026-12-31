#include "controller.h"
#define directory(key) zx_import("ziran/namespace/directory.c", key)
#define model(key) zx_import("./model.c", key)
#define at(list, i) get(list, num(i))
#define push(list, item) method(list, "push", item)

static Value branches(Value tab) {
  Value list = get(tab, "branches");
  return zx_truth(list) ? list : array();
}
void closeBranches(Value tab) {
  Value list = branches(tab);
  for (int i = 0; i < zx_length(list); i++)
    call(directory("directory_close"), get(at(list, i), "directory"));
  set(tab, "branches", array());
}
Value tickBranches(Value tab, Value time) {
  Value list = branches(tab);
  int changed = 0;
  for (int i = 0; i < zx_length(list); i++)
    if (zx_truth(call(directory("directory_tick"),
                      get(at(list, i), "directory"), time)))
      changed = 1;
  return zx_bool(changed);
}
void refreshBranches(Value tab, Value watch) {
  Value list = branches(tab), hidden = get(tab, "showHidden");
  for (int i = 0; i < zx_length(list); i++) {
    Value branch = at(list, i), dir = get(branch, "directory");
    if (zxv_equal(get(branch, "hidden"), hidden)) {
      call(directory("directory_refresh"), dir);
    } else {
      Value path = get(dir, "path");
      call(directory("directory_close"), dir);
      set(branch, "directory",
          call(directory("directory_open"), path,
               props("hidden", hidden, "watch", watch)));
      set(branch, "hidden", hidden);
    }
  }
}
// Consume each reachable watch once. Children use their own sibling sort.
static void appendRows(Value tab, Value rows, Value entries, Value parent,
                       int depth, Value byPath, Value kept) {
  for (int i = 0; i < zx_length(entries); i++) {
    Value entry = at(entries, i);
    push(rows, entry);
    int folder = zxv_equal(get(entry, "kind"), str("dir")) &&
                 !zx_truth(get(entry, "link"));
    if (!depth && !folder)
      continue;
    Value path = call(model("joinPath"), parent, get(entry, "name"));
    if (depth) {
      set(entry, "depth", num(depth));
      set(entry, "path", path);
    }
    if (!folder)
      continue;
    Value branch = get(byPath, path);
    if (!zx_truth(branch) || !zxv_equal(get(branch, "id"), get(entry, "id")))
      continue;
    Value dir = get(branch, "directory");
    if (zx_truth(get(dir, "error")))
      continue;
    set(byPath, path, zxv_undefined());
    push(kept, branch);
    set(entry, "expanded", zx_bool(1));
    Value children =
        call(model("directoryEntries"), dir, zx_bool(0), get(tab, "sortMode"),
             get(tab, "sortReverse"), get(tab, "showHidden"));
    appendRows(tab, rows, children, path, depth + 1, byPath, kept);
  }
}
Value expandedRows(Value tab, Value entries) {
  Value list = branches(tab);
  if (!zx_length(list))
    return entries;
  Value byPath = object(), rows = array(), kept = array();
  for (int i = 0; i < zx_length(list); i++) {
    Value branch = at(list, i);
    set(byPath, get(get(branch, "directory"), "path"), branch);
  }
  appendRows(tab, rows, entries, get(tab, "cwd"), 0, byPath, kept);
  if (zx_length(kept) != zx_length(list)) {
    for (int i = 0; i < zx_length(list); i++) {
      Value branch = at(list, i);
      if (zx_number(method(kept, "indexOf", branch)) < 0)
        call(directory("directory_close"), get(branch, "directory"));
    }
  }
  set(tab, "branches", kept);
  return rows;
}
