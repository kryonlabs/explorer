#include "controller.h"
#include "desktop-client.h"
#define filesystem                                                             \
  zx_import("ziran/namespace/filesystem.c", "filesystem_request")

static Value clipboardFlag(Value key) {
  return get(call(zx_import("ziran/clipboard/clipboard", "fileCapabilities")),
             key);
}
Value canCopyFiles(void) { return clipboardFlag(str("write")); }
Value canPasteFiles(void) { return clipboardFlag(str("read")); }
Value hasTrash(void) {
  Value result = call(filesystem, props("action", "capabilities"));
  return zx_bool(zx_truth(get(result, "ok")) &&
                 zxv_equal(get(result, "trash"), zx_bool(1)));
}
Value hostLimitations(Value lines) {
  if (!zx_truth(canCopyFiles()))
    method(lines, "push",
           "This host cannot write files to the clipboard. Cut and Copy are "
           "unavailable.");
  if (!zx_truth(canPasteFiles()))
    method(lines, "push",
           "This host cannot read files from the clipboard. Paste is "
           "unavailable.");
  if (!zx_truth(hasTrash()))
    method(lines, "push",
           "This host does not provide a Trash service. Trash and Restore are "
           "unavailable.");
  return lines;
}
// Linux reports the process user as the owner of its directory in /proc.
Value runsAsRoot(void) {
  Value desktop = call(desktopCapabilitiesFn());
  if (!zx_truth(get(desktop, "actions")))
    return zx_bool(0);
  Value link = call(filesystem, props("action", "stat", "path", "/proc/self"));
  if (!zx_truth(get(link, "ok")))
    return zx_bool(0);
  Value entry = get(link, "entry");
  Value target =
      call(filesystem,
           props("action", "linkTarget", "path", "/proc/self", "expected",
                 zx_truth(entry) ? get(entry, "revision") : zxv_undefined()));
  Value owner = get(target, "entry");
  return zx_bool(zx_truth(get(target, "ok")) && zx_truth(owner) &&
                 zxv_equal(get(owner, "uid"), num(0)));
}
