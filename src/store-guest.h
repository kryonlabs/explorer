// Capture the dialog before dispatch. guestChoice and guestProperties check
// identity before applying a delayed registry response.
static void receivedHandlers(Value request, Value apps) {
  guestChoice(get(request, "paths"), get(request, "mode"),
              get(request, "previous"), apps);
}
static void handlersFailed(Value request, Value error) {
  receivedHandlers(request, missing);
}
static void chooseGuest(Value paths, Value mode) {
  Value request =
      props("paths", paths, "mode", mode, "previous", read("dialog"));
  Value result = call(host("guestHandlers"), at(paths, 0));
  zxv_awaitable_react(result, zxv_callback(receivedHandlers),
                      zxv_callback(handlersFailed), request);
}
static void defaultFailed(Value path, Value error) {
  guestDefaultResult(path, yes(0));
}
static void setGuestDefault(Value path, Value id) {
  Value result = call(host("saveGuestDefault"), path, id);
  zxv_awaitable_react(result, zxv_callback(guestDefaultResult),
                      zxv_callback(defaultFailed), path);
}
// Properties remain usable when the registry is unavailable.
static void detailsUnavailable(Value lines, Value error) {}
static void guestDetails(Value lines, Value path) {
  Value result = call(host("guestHandlers"), path);
  zxv_awaitable_react(result, zxv_callback(guestProperties),
                      zxv_callback(detailsUnavailable), lines);
}
static int tryLaunch(Value path, Value id) {
  return truth(at(zx_protect(host("launchGuest"), path, id), 0));
}
