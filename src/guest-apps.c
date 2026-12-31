#include <zx.h>
#define process(name) zx_import("ziran/process/children.c", name)
#define eq(a, b) zxv_equal(a, zx(b))
#define flag(o, k) zx_truth(zx_get(o, k))
#define begins(s, c) zx_truth(zx_method(s, "startsWith", c))
static Value shell, children;
static int enabled;
static Value configureGuest(Value root, Value guest, Value executable) {
  shell = executable;
  children = zx_array();
  enabled = zx_truth(guest) && begins(guest, "/") && !eq(guest, "/") &&
            zxv_equal(guest, root) && zx_truth(shell) && begins(shell, "/");
  return zx_props("restricted", zx_bool(zx_truth(guest) || !eq(root, "/")),
                  "guestApps", zx_bool(enabled));
}
static int hasNull(Value text) {
  for (int i = 0; i < zx_length(text); i++)
    if (zx_number(zx_method(text, "charCodeAt", i)) == 0)
      return 1;
  return 0;
}
static Value fail(Value message) { return zx_props("error", message); }
// Keep namespace quoting for stat, then pass exactly one raw word to Taiji.
Value guestCommand(Value path, Value op, Value id) {
  if (!enabled || !begins(path, "/") || hasNull(path) ||
      zx_truth(zx_method(zx_method(path, "split", "/"), "includes", "..")))
    return fail(zx("Use a file in the guest namespace."));
  Value info =
      zx_call(zx_import("ziran/namespace/filesystem.c", "filesystem_request"),
              zx_props("action", "stat", "path", path));
  Value entry = zx_get(info, "entry");
  if (!flag(info, "ok") || !zx_truth(entry) || flag(entry, "link") ||
      !eq(zx_get(entry, "kind"), "file"))
    return fail(zx("Select a regular file inside the guest."));
  Value raw = zx("");
  int start = 0;
  for (int i = 0; i < zx_length(path); i++) {
    if (!eq(zx_method(path, "charAt", i), "\\"))
      continue;
    raw = zx_join(raw, zx_method(path, "slice", start, i));
    i++;
    if (eq(zx_method(path, "charAt", i), "\\"))
      raw = zx_join(raw, "\\");
    else {
      // Stat validated the escape. Non-UTF-8 bytes cannot round-trip in argv.
      Value digits =
          zx_method(zx_method(path, "slice", i + 1, i + 3), "toLowerCase");
      int byte = 0;
      for (int j = 0; j < 2; j++) {
        int digit = zx_number(zx_method(zx("0123456789abcdef"), "indexOf",
                                        zx_method(digits, "charAt", j)));
        if (digit < 0 || zx_length(digits) != 2)
          return fail(zx("Use a file in the guest namespace."));
        byte = byte * 16 + digit;
      }
      if (byte > 127)
        return fail(zx("Guest applications require UTF-8 names."));
      raw = zx_join(raw, zxv_char(byte));
      i += 2;
    }
    start = i + 1;
  }
  raw = zx_join(raw, zx_method(path, "slice", start));
  Value args = zx_list(shell, op, raw);
  if (eq(op, "--set-default") || zx_truth(id))
    zxv_append(args, id);
  return zx_props("args", args, "options",
                  zx_props("timeoutMs", 5000, "outputLimit",
                           eq(op, "--handlers") ? 1048576 : 65536));
}
Value parseHandlers(Value text, double code) {
  Value parsed = zxv_json_parse_safe(text), apps = zx_get(parsed, "value");
  if (code || !flag(parsed, "ok") || zxv_value_type(apps) != ZXV_OBJECT ||
      !zxv_equal(zx_get(apps, "ok"), zx_bool(1)) ||
      !zxv_is_string(zx_get(apps, "mime")) ||
      !zxv_is_string(zx_get(apps, "defaultHandler")) ||
      !zxv_is_array(zx_get(apps, "handlers")))
    return zx_null();
  Value handlers = zx_get(apps, "handlers");
  for (int i = 0; i < zx_length(handlers); i++) {
    Value item = zx_get(handlers, i);
    if (zxv_value_type(item) != ZXV_OBJECT)
      return zx_null();
    Value id = zx_get(item, "id");
    if (!zxv_is_string(id) ||
        !zx_truth(zx_method(id, "endsWith", ".desktop")) ||
        zx_truth(zx_method(id, "includes", "/")) || hasNull(id) ||
        !zxv_is_string(zx_get(item, "name")))
      return zx_null();
  }
  return apps;
}
Value launchDocument(Value path, Value id) {
  Value cmd = guestCommand(path, zx("--open"), id);
  if (flag(cmd, "error"))
    return zx_get(cmd, "error");
  // spawn supplies argv[0]. The child may live as long as its document.
  Value pid = zx_call(process("spawn"), shell,
                      zx_method(zx_get(cmd, "args"), "slice", 1));
  if (zx_number(pid) < 1)
    return zx("Cannot start guest application.");
  zxv_append(children, zx_props("pid", pid, "path", path));
  return zx("");
}
Value pollGuestApps(void) {
  Value failure = zx("");
  for (int i = (int)zx_length(children) - 1; i >= 0; i--) {
    Value child = zx_get(children, i);
    double code = zx_number(zx_call(process("poll"), zx_get(child, "pid")));
    if (code == -1)
      continue;
    zx_method(children, "splice", i, 1);
    if (code != 0)
      failure = zx_join("Guest application failed for ", zx_get(child, "path"));
  }
  return failure;
}

Value guestMode(void) {
  static Value mode;
  static int initialized;
  if (!initialized) {
    Value env = zx_import("ziran/process/command.c", "zx_command_env");
    mode = configureGuest(zx_call(env, "ZX_NAMESPACE_ROOT"),
                          zx_call(env, "TAIJI_ROOT"), zx_call(env, "SHELL"));
    initialized = 1;
  }
  return mode;
}

static void captureFailed(Value promise, Value error) {
  zxv_awaitable_settle(promise, error, 1);
}
static void savedDefault(Value promise, Value result) {
  zxv_awaitable_settle(promise, zx_bool(eq(zx_get(result, "code"), 0)), 0);
}
static void receivedApps(Value promise, Value result) {
  Value decoder = zx_call(zx_import("ziran/bytes/encoding.c", "TextDecoder"),
                          zxv_undefined(), zxv_undefined());
  Value text = zx_method(decoder, "decode", zx_get(result, "output"));
  Value apps = parseHandlers(text, zx_number(zx_get(result, "code")));
  if (zx_truth(apps))
    zxv_awaitable_settle(promise, apps, 0);
  else
    captureFailed(promise, zx("Cannot read guest applications."));
}
static Value capture(Value path, Value op, Value id, Value done) {
  guestMode();
  Value promise = zxv_awaitable_new();
  Value cmd = guestCommand(path, op, id);
  if (flag(cmd, "error")) {
    captureFailed(promise, zx_get(cmd, "error"));
    return promise;
  }
  Value result = zx_protect(process("runCapture"), zx_get(cmd, "args"),
                            zx_get(cmd, "options"));
  if (zx_truth(zx_get(result, 0)))
    zxv_awaitable_react(zx_get(result, 1), done, zxv_callback(captureFailed), promise);
  else
    captureFailed(promise, zx_get(result, 1));
  return promise;
}
Value guestHandlers(Value path) {
  return capture(path, zx("--handlers"), zx(""), zxv_callback(receivedApps));
}
Value saveGuestDefault(Value path, Value id) {
  return capture(path, zx("--set-default"), id, zxv_callback(savedDefault));
}
void launchGuest(Value path, Value id) {
  guestMode();
  Value error = launchDocument(path, id);
  if (zx_truth(error)) zxv_throw(error);
}
