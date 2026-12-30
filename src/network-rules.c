#include <zx.h>
#define has(o, k) zx_truth(zx_get(o, k))
#define is(name) zx_equal(op, name)

Value pausable(Value request) {
  Value op = zx_get(request, "op");
  return zx_bool(is("download") || is("upload") || is("copyRemote") ||
                 (is("moveRemote") && has(request, "merge")) ||
                 is("moveToLocal") || is("moveToServer"));
}
Value hasMoveHistory(Value request) {
  Value op = zx_get(request, "op");
  return zx_bool(
      is("restoreMove") ||
      ((is("moveRemote") || is("moveToLocal") || is("moveToServer")) &&
       (has(request, "merge") || has(request, "replace"))));
}
Value transferPath(Value request) {
  Value op = zx_get(request, "op");
  if (is("upload") || is("moveToServer"))
    return zx_get(request, "source");
  return has(request, "uri") ? zx_get(request, "uri") : zx("");
}
Value queuedServerLabel(Value batch) {
  Value request = zx_get(zx_get(batch, 0), "request"),
        op = zx_get(request, "op");
  Value destination = is("upload")       ? zx_get(request, "uri")
                      : is("download")   ? zx_get(request, "directory")
                      : is("copyRemote") ? zx_get(request, "destination")
                                         : zx("");
  return zx_join("Copy · ", zx_text(zx_length(batch)), " · ",
                 transferPath(request), " → ", destination);
}
Value historyAction(Value request, Value item) {
  if (zx_truth(item) &&
      !zxv_equal(zx_get(item, "templateRevision"), zxv_undefined()))
    return zx("Create document");
  Value op = zx_get(request, "op");
  if (is("renameRemote"))
    return zx("Rename");
  if (is("chmodRemote"))
    return zx("Change permissions");
  if (is("trashRemote"))
    return zx("Move to Trash");
  if (is("createRemoteFolder"))
    return zx("New folder");
  if (is("createRemoteFile"))
    return zx("New file");
  if (is("linkRemote"))
    return zx("Create link");
  if (is("moveRemote") || is("moveToServer") || is("moveToLocal"))
    return zx("Move");
  if (is("upload"))
    return zx("Upload");
  if (is("download"))
    return zx("Download");
  return zx("Copy");
}
Value selectedLocations(Value tab, Value rows) {
  Value state = zx_get(tab, "remote"), result = zx_array();
  if (!zx_truth(state))
    return result;
  Value selected = zx_get(state, "selected");
  for (int i = 0; i < zx_length(rows); i++) {
    Value item = zx_get(rows, i);
    if (zxv_equal(zx_get(selected, zx_get(item, "uri")), zx_bool(1)))
      zx_method(result, "push", item);
  }
  return result;
}
Value canTrashItems(Value items) {
  for (int i = 0; i < zx_length(items); i++)
    if (!has(zx_get(items, i), "canTrash"))
      return zx_bool(0);
  return zx_bool(zx_length(items) > 0);
}
Value canEditServerPermissions(Value items) {
  for (int i = 0; i < zx_length(items); i++) {
    Value item = zx_get(items, i);
    if (!has(item, "canChmod") || has(item, "link") ||
        zxv_equal(zx_get(item, "mode"), zxv_undefined()) ||
        !has(item, "revision"))
      return zx_bool(0);
  }
  return zx_bool(zx_length(items) > 0);
}
