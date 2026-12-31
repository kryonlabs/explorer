#include "desktop-client.h"
#include "state-access.h"
#include <zx.h>
#define store(name) zx_import("./store-core.c", name)
#define pref(name)                                                             \
  zx_call(zx_import("./preferences-state.c", "preferenceValue"), name)
#define nav(name) zx_import("./navigation.c", name)
#define network(name) zx_import("./network-core.c", name)
#define read(signal) zx_get(signal, "value")
#define state(name) read(storeField(name))
#define flag(name) zx_truth(state(name))
#define eq(value, text) zxv_equal(value, zx(text))
#define number(obj, key) zx_number(zx_get(obj, key))
#define shortcut(label, key)                                                   \
  zx_call(zx_import("./shortcut-state.c", "shortcutLabel"), label, key)
#define current() zx_call(store("currentTab"))
#define capabilities() zx_call(desktopCapabilitiesFn())
#define available(name) zx_truth(zx_call(zx_import("./capabilities.c", name)))
#define push(list, item) zx_method(list, "push", item)
#define menuText(text)                                                         \
  zx_call(zx_import("./sidebar-labels.c", "sidebarLabel"), text)
#define spanishUI()                                                            \
  zx_truth(zx_call(zx_import("./sidebar-labels.c", "spanishLocale")))
static Value category(int index) {
  return zx_get(zx_list("File", "Edit", "View", "Go", "Bookmarks", "Help"),
                index - 1);
}
static Value commandId(int index, Value id) {
  return zx_join("menu.", zx_text(index), ".", id);
}
