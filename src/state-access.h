#ifndef EXPLORER_STATE_ACCESS_H
#define EXPLORER_STATE_ACCESS_H
// UI fixtures provide their own signal objects. The running application shares
// each controller's objects across the entry point, commands and views.
#ifndef appField
#ifdef EXPLORER_CONTROLLER_TEST
#define appField(module, fn, key) call(zx_import(module, fn), key)
#else
#define appField(module, fn, key) zx_call(zx_import(module, fn), key)
#endif
#endif
#define modelField(key) appField("./model-state.c", "modelValue", key)
#define storeField(key) appField("./store-core.c", "storeValue", key)
#define navField(key) appField("./interaction-state.c", "navigationValue", key)
#define deviceField(key) appField("./interaction-state.c", "deviceValue", key)
#define placeField(key) appField("./interaction-state.c", "placeValue", key)
#define copyField(key) appField("./copy-state.c", "copyValue", key)
#endif
