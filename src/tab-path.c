#include <zx.h>

// Resolve local segments lexically, without probing the filesystem or walking
// above the namespace root. Mounted locations keep their original URI spelling.
Value normalize(Value path) {
  Value parts = zx_method(path, "split", "/"), stack = zx_array();
  int count = 0;
  for (int i = 0; i < zx_length(parts); i++) {
    Value part = zx_get(parts, i);
    if (zx_equal(part, "..")) {
      if (count)
        count--;
    } else if (zx_length(part) && !zx_equal(part, ".")) {
      zx_set(stack, count, part);
      count++;
    }
  }
  Value result = zx("");
  for (int i = 0; i < count; i++)
    result = zx_join(result, "/", zx_get(stack, i));
  return count ? result : zx("/");
}

Value isNetworkPath(Value path, Value names) {
  return zx_bool(zx_equal(path, "network:///") ||
                 (zx_number(zx_method(path, "indexOf", "://")) > 0 &&
                  zxv_is_string(zx_get(names, path))));
}
Value virtualLabel(Value path, Value names) {
  if (zx_equal(path, "network:///"))
    return zx("Network");
  if (zx_truth(isNetworkPath(path, names)))
    return zx_get(names, path);
  if (zx_equal(path, "computer:///"))
    return zx("Computer");
  if (zx_equal(path, "recent:///"))
    return zx("Recent");
  return zx("");
}
Value resolveLocation(Value base, Value input, Value home, Value names) {
  if (zx_truth(virtualLabel(input, names)))
    return input;
  if (zx_truth(virtualLabel(base, names)))
    base = home;
  if (!zx_length(input))
    return base;
  if (zx_equal(input, "~") || zx_equal(input, "~/"))
    return home;
  if (zx_truth(zx_method(input, "startsWith", "~/")))
    return normalize(zx_join(home, zx_method(input, "slice", 1)));
  if (zx_truth(zx_method(input, "startsWith", "/")))
    return normalize(input);
  return normalize(zx_join(base, "/", input));
}
Value breadcrumbTrail(Value cwd, Value parents, Value names) {
  Value trail = zx_array();
  if (zx_truth(zx_get(parents, cwd))) {
    Value path = cwd, chain = zx_array();
    while (zx_truth(path) && zxv_index(chain, path, 0) < 0) {
      zxv_append(chain, path);
      path = zx_get(parents, path);
    }
    for (int i = zx_length(chain) - 1; i >= 0; i--)
      zxv_append(trail, zx_get(chain, i));
  } else if (!zx_truth(virtualLabel(cwd, names))) {
    zxv_append(trail, zx("/"));
    Value parts = zx_method(cwd, "split", "/"), walked = zx("");
    for (int i = 0; i < zx_length(parts); i++) {
      Value part = zx_get(parts, i);
      if (!zx_length(part))
        continue;
      walked = zx_join(walked, "/", part);
      zxv_append(trail, walked);
    }
  }
  return trail;
}

// Each history stack ends at the closest neighbour. Construct the new stacks
// before opening the destination so a failed refresh leaves both untouched.
Value visitHistory(Value cwd, Value back, Value forward, Value track,
                   double limit) {
  int save = zx_truth(track), n = zx_length(back),
      start = save && n >= limit ? n - (int)limit + 1 : 0;
  Value past = zxv_range(back, start, n);
  if (save)
    zxv_append(past, cwd);
  return zx_props("back", past, "forward",
                  save ? zx_array()
                       : zxv_range(forward, 0, zx_length(forward)));
}
Value historyStep(Value cwd, Value back, Value forward, Value previous,
                  double distance) {
  int prev = zx_truth(previous);
  Value from = prev ? back : forward, to = prev ? forward : back;
  int n = zx_length(from);
  if (!(distance >= 1 && distance <= n) || distance != (int)distance)
    return zx_null();
  int index = n - (int)distance;
  Value keep = zxv_range(from, 0, index),
        other = zxv_range(to, 0, zx_length(to));
  zxv_append(other, cwd);
  for (int i = n - 1; i > index; i--)
    zxv_append(other, zx_get(from, i));
  return zx_props("cwd", zx_get(from, index), "back", prev ? keep : other,
                  "forward", prev ? other : keep);
}
