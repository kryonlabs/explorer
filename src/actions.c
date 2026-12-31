#include "controller.h"
#define command(name) zx_import("./action-command.c", name)

static Value actions;
Value actionSignal(void) {
  if (!zx_truth(actions))
    actions = zx_signal(array());
  return actions;
}
Value actionTypes(void) {
  return listOf("Folder", "Image", "Audio", "Video", "Text", "Other");
}
Value customActionTarget(Value entry, Value path) {
  return call(command("actionTarget"), entry, path, actionTypes());
}
Value customActionMenu(Value selection, Value group) {
  return call(command("actionMenu"), get(actionSignal(), "value"), selection,
              group);
}
Value newActionId(void) { return join("n", zx_text(num(zxv_now()))); }
Value customFolderActions(void) {
  return call(command("folderActions"), get(actionSignal(), "value"));
}
void loadActions(void) {
  Value saved = zxv_read_data(str("explorer"), str("actions"), str("[]"));
  set(actionSignal(), "value", call(command("decodeActions"), saved));
}
void saveActions(Value changed) {
  Value next = call(command("identifyActions"), changed);
  zxv_write_data(str("explorer"), str("actions"), zxv_json_stringify(next));
  set(actionSignal(), "value", next);
}
