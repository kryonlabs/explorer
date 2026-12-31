#include "controller-fixture.h"
#define zxv_local_time(seconds)                                                \
  call(zx_import("ziran", "localTime"), num(seconds))
#include "../src/model-state.c"
