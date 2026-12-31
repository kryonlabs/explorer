#include <zx.h>

static Value fail(Value message) {
  return zx_props("steps", zx_array(), "problem", message);
}
static int invalid(Value name) {
  if (!zx_truth(name) || zx_equal(name, ".") || zx_equal(name, ".."))
    return 1;
  for (int i = 0; i < zx_length(name); i++) {
    int code = zx_number(zx_method(name, "charCodeAt", i));
    if (!code || code == '/')
      return 1;
  }
  return 0;
}
// Compare decoded paths within a namespace. Indices refer to the original
// provider entries, keeping revisions and encoded server URIs intact.
Value planRenames(Value paths, Value names, Value occupied) {
  Value parentPath = zx_import("./model.c", "parentPath"),
        joinPath = zx_import("./model.c", "joinPath");
  int n = zx_length(paths), changed = 0;
  if (!n || n != zx_length(names))
    return fail(zx("Select items to rename"));
  Value sources = zx_object(), destinations = zx_object(), targets = zx_array(),
        steps = zx_array();
  for (int i = 0; i < n; i++) {
    Value name = zx_get(names, i), path = zx_get(paths, i);
    if (invalid(name))
      return fail(zx("Enter one file or folder name"));
    if (zx_truth(zx_get(sources, path)))
      return fail(zx_join("Repeated source: ", path));
    zx_set(sources, path, i + 1);
    Value target = zx_call(joinPath, zx_call(parentPath, path), name);
    if (zx_truth(zx_get(destinations, target)))
      return fail(zx_join("Duplicate destination: ", name));
    zx_set(destinations, target, i + 1);
    zx_method(targets, "push", target);
  }
  // Each free destination starts a chain. Walk it backwards so that every
  // occupied source is moved out of the way before its name is reused.
  for (int i = 0; i < n; i++) {
    Value path = zx_get(paths, i), target = zx_get(targets, i);
    if (zxv_equal(path, target))
      continue;
    changed++;
    for (Value parent = zx_call(parentPath, path); !zx_equal(parent, "/");
         parent = zx_call(parentPath, parent)) {
      Value owner = zx_get(sources, parent);
      if (zx_truth(owner) && !zxv_equal(owner, zx_get(destinations, parent)))
        return fail(
            zx_join("Rename the folder and its contents separately: ", parent));
    }
    if (zx_truth(zx_get(sources, target)))
      continue;
    if (zx_truth(zx_call(occupied, target)))
      return fail(zx_join("Already exists: ", zx_get(names, i)));
    int index = i;
    for (;;) {
      zx_method(
          steps, "push",
          zx_props("index", index, "destination", zx_get(targets, index)));
      Value next = zx_get(destinations, zx_get(paths, index));
      if (!zx_truth(next))
        break;
      index = zx_number(next) - 1;
    }
  }
  if (zx_length(steps) != changed)
    return fail(zx("Names form a cycle. Rename one item separately first."));
  return zx_props("steps", steps, "problem", "");
}
