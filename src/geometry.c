#include "controller.h"

#define sizeFn(name) zx_import("./window-size.c", name)
#define read(key, initial) zxv_read_data(str("explorer"), key, str(initial))
#define write(key, value) zxv_write_data(str("explorer"), key, value)
#define value(key) get(geometryValue(str(key)), "value")
#define update(key, v) set(geometryValue(str(key)), "value", v)

static Value geometry;
static int bulk;
static Value sizeKey(void) {
  return bulk ? str("bulk-window-size") : str("window-size");
}
static Value initialSize(Value key, int renamer) {
  Value parsed = zxv_json_parse_safe(read(key, "{}"));
  return call(sizeFn("restoreSize"),
              zx_truth(get(parsed, "ok")) ? get(parsed, "value") : zxv_null(),
              zx_bool(renamer));
}
Value geometryState(void) {
  if (zx_truth(geometry))
    return geometry;
  Value arguments =
      call(zx_import("ziran/process/command.c", "zx_command_argv"));
  bulk =
      zx_truth(call(zx_import("./startup-host.c", "bulkArguments"), arguments));
  Value normal = initialSize(str("window-size"), 0);
  Value initial = bulk && zx_truth(get(normal, "remember"))
                      ? initialSize(sizeKey(), 1)
                      : normal;
  Value width = num(zx_number(read(str("sidebar-width"), "170")));
  geometry =
      props("initialWindow", initial, "rememberSize",
            zx_signal(get(initial, "remember")), "sidebarWidth",
            zx_signal(call(sizeFn("restoredSidebar"), width)), "canFrame",
            zx_signal(zx_bool(0)), "clientFrame", zx_signal(zx_bool(0)),
            "resize", props("current", initial, "normal", initial));
  return geometry;
}
Value geometryValue(Value key) { return get(geometryState(), key); }
static void persist(void) {
  Value current = get(get(geometry, "resize"), "current");
  Value saved = props("remember", value("rememberSize"));
  if (zx_truth(value("rememberSize"))) {
    set(saved, "width", get(current, "width"));
    set(saved, "height", get(current, "height"));
    set(saved, "maximized", get(current, "maximized"));
  }
  write(sizeKey(), zxv_json_stringify(saved));
  set(geometry, "resize", props("current", current, "normal", current));
}
void toggleSize(void) {
  Value remember = zx_bool(!zx_truth(value("rememberSize")));
  update("rememberSize", remember);
  // The preference is global, but the two windows have independent dimensions.
  if (bulk)
    write(str("window-size"), zxv_json_stringify(props("remember", remember)));
  else if (!zx_truth(remember))
    write(str("bulk-window-size"), str("{}"));
  persist();
}
void trackSize(Value time, Value closing) {
  if (!zx_truth(value("rememberSize")))
    return;
  Value next = call(sizeFn("resizeWindow"), get(geometry, "resize"),
                    zxv_viewport(), time, zx_bool(zx_truth(closing)));
  set(geometry, "resize", next);
  if (zx_truth(get(next, "save")))
    persist();
}
Value sidebarMaximum(void) {
  return call(sizeFn("sidebarLimit"), get(zxv_viewport(), "width"));
}
Value displayedWidth(void) {
  return num(
      fmin(zx_number(value("sidebarWidth")), zx_number(sidebarMaximum())));
}
void saveSidebar(void) {
  write(str("sidebar-width"), zx_text(value("sidebarWidth")));
}
Value windowControl(Value action) {
  return call(zxv_native("window.control"), action);
}
void loadFrame(void) {
  update("canFrame", windowControl(str("available")));
  if (zx_truth(value("canFrame")) &&
      zx_number(read(str("client-frame"), "0")) == 1)
    update("clientFrame", windowControl(str("clientFrame")));
}
void toggleFrame(void) {
  int next = !zx_truth(value("clientFrame"));
  if (!zx_truth(value("canFrame")) ||
      !zx_truth(windowControl(next ? str("clientFrame") : str("systemFrame"))))
    return;
  update("clientFrame", zx_bool(next));
  write(str("client-frame"), next ? str("1") : str("0"));
}
