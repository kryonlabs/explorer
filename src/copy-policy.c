#include "controller.h"

#define at(a, i) get(a, num(i))
#define present(o, k) zx_truth(get(o, k))
#define contains(a, v) (zx_number(method(a, "indexOf", v)) >= 0)

// Order is persisted in preferences and shared by both transfer providers.
Value intermediateModes(void) {
  return listOf("Always", "Server transfers only", "Never for new files");
}
Value copyModes(void) {
  return listOf("One at a time", "Independent copies", "Local files only",
                "Same local filesystem", "Idle local filesystems");
}

Value directCopy(Value mode, Value server) {
  return zx_bool(zx_number(mode) == 2 ||
                 (zx_number(mode) == 1 && !zx_truth(server)));
}

static int local(Value path, Value mounts, int devices) {
  for (int i = 0; i < zx_length(mounts); i++) {
    Value mount = at(mounts, i), root = get(mount, "path");
    if (!zx_truth(root) ||
        !(devices ? present(mount, "canEject") || present(mount, "uri")
                  : present(mount, "removable")))
      continue;
    if (zxv_equal(root, path) || zxv_equal(root, str("/")) ||
        zx_truth(method(path, "startsWith", join(root, "/"))))
      return 0;
  }
  return 1;
}

// A new destination has no device ID yet. Inspect its parent once per batch,
// bounding synchronous namespace reads before scheduling another copy.
static Value filesystems(Value tasks, Value devices, Value volumes,
                         Value parent, Value stat) {
  Value ids = array(), seen = object();
  int reads = 0;
  for (int i = 0; i < zx_length(tasks); i++) {
    Value task = at(tasks, i), to = get(task, "destination");
    if (!zx_truth(to))
      return array();
    for (int dest = 0; dest < 2; dest++) {
      Value path = dest ? call(parent, to) : get(task, "path");
      if (present(seen, path))
        continue;
      set(seen, path, zx_bool(1));
      if (++reads > 128 || !local(path, volumes, 0) || !local(path, devices, 1))
        return array();
      Value result = call(stat, props("action", "stat", "path", path));
      if (!present(result, "ok") || !present(result, "entry"))
        return array();
      Value id = get(get(result, "entry"), "device");
      if (!zx_truth(id))
        return array();
      if (!contains(ids, id))
        method(ids, "push", id);
    }
  }
  return ids;
}

Value allowParallelCopy(Value mode, Value active, Value next, Value devices,
                        Value volumes, Value parent, Value stat) {
  int policy = zx_number(mode);
  if (policy < 2)
    return zx_bool(policy == 1);
  Value a = filesystems(active, devices, volumes, parent, stat);
  if (!zx_length(a))
    return zx_bool(0);
  Value b = filesystems(next, devices, volumes, parent, stat);
  if (!zx_length(b))
    return zx_bool(0);
  if (policy == 2)
    return zx_bool(1);
  if (policy == 3)
    return zx_bool(zx_length(a) == 1 && zx_length(b) == 1 &&
                   zxv_equal(at(a, 0), at(b, 0)));
  for (int i = 0; i < zx_length(b); i++)
    if (contains(a, at(b, i)))
      return zx_bool(0);
  return zx_bool(1);
}
