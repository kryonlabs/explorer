#include "controller.h"
#define policy(name) zx_import("./copy-policy.c", name)
static Value settings;
Value initializeCopyPolicy(void) {
  if (!zx_truth(settings))
    settings = props("intermediateModes", call(policy("intermediateModes")),
                     "intermediateMode", zx_signal(num(0)), "copyModes",
                     call(policy("copyModes")), "copyMode", zx_signal(num(0)),
                     "mountedDevices", zx_signal(array()), "mountedVolumes",
                     zx_signal(array()));
  return settings;
}
Value copyValue(Value key) { return get(initializeCopyPolicy(), key); }
#define read(key) get(copyValue(str(key)), "value")
Value useDirectCopy(Value server) {
  return call(policy("directCopy"), read("intermediateMode"), server);
}
Value parallelCopyAllowed(Value active, Value next) {
  return call(policy("allowParallelCopy"), read("copyMode"), active, next,
              read("mountedDevices"), read("mountedVolumes"),
              zx_import("./model.c", "parentPath"),
              zx_import("ziran/namespace/filesystem.c", "filesystem_request"));
}
