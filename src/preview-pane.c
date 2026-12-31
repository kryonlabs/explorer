#include "controller.h"

static Value visible, embedded;
static Value savedFlag(Value key) {
  return zx_bool(
      zxv_equal(zxv_read_data(str("explorer"), key, str("0")), str("1")));
}
static void toggle(Value signal, Value key) {
  int next = !zx_truth(get(signal, "value"));
  set(signal, "value", zx_bool(next));
  zxv_write_data(str("explorer"), key, next ? str("1") : str("0"));
}
Value previewVisible(void) {
  if (!zx_truth(visible))
    visible = zx_signal(zx_bool(0));
  return visible;
}
Value embeddedPreview(void) {
  if (!zx_truth(embedded))
    embedded = zx_signal(savedFlag(str("embedded-preview")));
  return embedded;
}
void loadPreview(void) {
  set(previewVisible(), "value", savedFlag(str("preview-pane")));
}
void togglePlacement(void) {
  toggle(embeddedPreview(), str("embedded-preview"));
}
void togglePreview(void) { toggle(previewVisible(), str("preview-pane")); }
