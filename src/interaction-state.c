#include "controller.h"
#include "state-access.h"
#define interaction(key) zx_import("./interaction.c", key)
#define storeFn(key) zx_import("./store-core.c", key)
static Value navigation, devices, places, clicks, prefix;
// Create mount signals before the first device scan. Copy scheduling reads the
// same signals, including while the active pane is displaying a remote folder.
Value initializeInteractions(void) {
  if (!zx_truth(navigation)) {
    navigation = call(interaction("navigationState"));
    devices = call(interaction("deviceState"), copyField("mountedDevices"),
                   copyField("mountedVolumes"));
    places = call(interaction("placeState"), storeField("homeDirectory"),
                  storeFn("userFolder"), storeField("RECENT"));
    clicks = call(interaction("clickState"));
    prefix = call(interaction("prefixState"), storeFn("currentTab"),
                  storeField("dialog"), storeField("editingLocation"),
                  storeField("menuIndex"), storeField("context"),
                  zx_import("./model.c", "searchKey"));
  }
  return props("navigation", navigation, "devices", devices, "places", places);
}
Value navigationValue(Value key) { return get(navigation, key); }
Value deviceValue(Value key) { return get(devices, key); }
Value placeValue(Value key) { return get(places, key); }
void toggleSidebarPlace(Value index) {
  call(interaction("togglePlace"), places, index);
}
Value sidebarPlaceIcon(Value path) {
  return call(interaction("placeIcon"), places, path);
}
void clearClick(void) { call(interaction("resetClick"), clicks); }
Value clickRepeated(Value tab, Value pane, Value path, Value event) {
  return call(interaction("repeatedClick"), clicks, tab, pane, path, event,
              num(zxv_now()));
}
Value prefixHint(void) { return get(prefix, "hint"); }
void clearPrefix(void) { call(interaction("resetPrefix"), prefix); }
Value tickPrefix(void) {
  return call(interaction("expirePrefix"), prefix, num(zxv_now()));
}
Value typeaheadKey(Value event, Value rows, Value focused, Value select) {
  return call(interaction("typeahead"), prefix, event, rows, focused, select,
              num(zxv_now()));
}
