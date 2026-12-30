#include <zx.h>

#define get(module, name) zx_import(module, name)
#include "key-dispatch.h"

Value handleKey(Value event) { return handleExplorerKey(event); }
