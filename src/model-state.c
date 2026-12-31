#include "controller.h"
static Value settings;
static Value localClock(Value seconds) {
  return zxv_local_time(zx_number(seconds));
}
static Value clockMillis(void) { return num(zxv_now()); }
Value initializeModel(void) {
  if (zx_truth(settings))
    return settings;
#ifndef EXPLORER_CONTROLLER_TEST
  zx_load("ziran/namespace/client.c");
#endif
  settings =
      props("binarySizes", zx_signal(zx_bool(0)), "caseSensitive",
            zx_signal(zx_bool(0)), "dateStyles",
            listOf("YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY", "Custom", "Simple",
                   "Short", "Long", "ISO 8601", "Custom with relative dates"),
            "dateFormat", zx_signal(num(0)), "customDate",
            zx_signal(str("%Y-%m-%d %H:%M:%S")), "serverThumbnails",
            zx_signal(zx_bool(0)), "thumbnails", zx_signal(zx_bool(1)),
            "thumbnailLimit", zx_signal(num(32)), "showEmblems",
            zx_signal(zx_bool(1)), "showHighlights", zx_signal(zx_bool(1)),
            "foldersFirst", zx_signal(zx_bool(1)));
  set(settings, "filesystem",
      zx_import("ziran/namespace/filesystem.c", "filesystem_request"));
  set(settings, "openDirectory",
      zx_import("ziran/namespace/directory.c", "directory_open"));
  set(settings, "tickDirectory",
      zx_import("ziran/namespace/directory.c", "directory_tick"));
  set(settings, "closeDirectory",
      zx_import("ziran/namespace/directory.c", "directory_close"));
  set(settings, "localTime", zxv_callback(localClock));
  set(settings, "zoneDate", zx_import("ziran/lua/os", "zoneDate"));
  set(settings, "now", zxv_callback(clockMillis));
  call(zx_import("./model.c", "bindModel"), settings);
  return settings;
}
Value modelValue(Value key) { return get(initializeModel(), key); }
