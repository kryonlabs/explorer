#include <zx.h>

static int selectable(Value item) {
  return !zx_truth(zx_get(item, "disabled")) &&
         !zxv_equal(zx_get(item, "kind"), zx("separator"));
}

// Wrap in either direction, skipping unavailable entries and dividers.
int menuTarget(Value key, Value items, int current) {
  int count = zx_length(items);
  int step = 1;
  if (zxv_equal(key, zx("Home")))
    current = -1;
  else if (zxv_equal(key, zx("End"))) {
    current = count;
    step = -1;
  } else if (zxv_equal(key, zx("ArrowUp"))) {
    step = -1;
    if (current < 0)
      current = count;
  } else if (!zxv_equal(key, zx("ArrowDown")))
    return -1;
  for (int i = 0; i < count; i++) {
    current = (current + step + count) % count;
    if (selectable(zx_get(items, current)))
      return current;
  }
  return -1;
}

int menuAccess(Value key, Value items) {
  if (zx_length(key) != 1)
    return -1;
  Value letter = zx_method(key, "toUpperCase");
  for (int i = 0; i < zx_length(items); i++) {
    Value item = zx_get(items, i), access = zx_get(item, "accessKey");
    if (selectable(item) && zxv_is_string(access) &&
        zxv_equal(zx_method(access, "toUpperCase"), letter))
      return i;
  }
  return -1;
}
