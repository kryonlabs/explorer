#include <zx.h>

// Folder commands in visible menus apply to the entire selection.
static int onlyLocalFolders(Value entries) {
  for (int i = 0; i < zx_length(entries); ++i)
    if (!zxv_equal(zx_get(zx_get(entries, i), "kind"), zx("dir")))
      return 0;
  return zx_length(entries) > 0;
}

static Value folderCommandLabel(int count, int windows) {
  Value label = zx_import("./sidebar-labels.c", "sidebarLabel");
  if (count == 1)
    return zx_call(label, windows ? "Open in new Window" : "Open in new Tab");
  Value format = zx_call(label, windows ? "Open in %d New Windows"
                                        : "Open in %d New Tabs");
  return zx_method(format, "replace", "%d", zx_text(count));
}
