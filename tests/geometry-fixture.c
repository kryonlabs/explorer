#include "controller-fixture.h"
#define zxv_viewport() call(zx_import("ziran", "viewport"))
#define zxv_native(name) call(zx_import("ziran", "native"), name)
#include "../src/geometry.c"
