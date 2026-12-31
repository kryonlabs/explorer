// Desktop operations share one request entry point. Controller fixtures can
// bind individual operations to the corresponding recorded host calls.
#ifndef desktopOperation
#define desktopOperation(name)                                                 \
  zx_import("ziran/desktop/client.c", "desktop_request")
#endif
#ifndef desktopCapabilitiesFn
#define desktopCapabilitiesFn()                                                \
  zx_import("ziran/desktop/client.c", "desktop_capabilities")
#endif
