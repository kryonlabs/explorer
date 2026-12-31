#include <zx.h>
static Value host;
#define get(module, name) zx_get(host, name)
#define appField(module, fn, key) zx_get(host, key)
#define zxv_focus(id) zx_call(zx_get(host, "focus"), id)
#include "../src/navigation.c"

Value fixture(Value provider, Value op, Value args, Value saved) {
  host = provider;
  parked = zx_get(host, "parked");
  if (zx_truth(saved))
    put(parked, saved);
  else
    put(parked, emptyPane());
  Value a = zx_get(args, 0);
  if (zx_equal(op, "toggleSplit"))
    toggleSplit();
  else if (zx_equal(op, "activatePane"))
    activatePane(zx_number(a));
  else if (zx_equal(op, "requestSplit"))
    requestSplit();
  else if (zx_equal(op, "confirmClosePane"))
    confirmClosePane();
  else if (zx_equal(op, "closeTabAt"))
    closeTabAt(zx_number(a), num(args, 1));
  else if (zx_equal(op, "closePaneTab"))
    closePaneTab();
  else if (zx_equal(op, "moveTabToOtherPane"))
    moveTabToOtherPane();
  else if (zx_equal(op, "otherPane"))
    otherPane();
  else if (zx_equal(op, "toggleSidePane"))
    toggleSidePane(a);
  else if (zx_equal(op, "restorePanes"))
    restorePanes(a, num(args, 1), num(args, 2), num(args, 3), num(args, 4));
  else if (zx_equal(op, "middleOpen"))
    middleOpen(a);
  else if (zx_equal(op, "newWindow"))
    newWindow(a);
  else if (zx_equal(op, "openFolderWindow"))
    return openFolderWindow(a);
  else if (zx_equal(op, "detachTab"))
    detachTab();
  else if (zx_equal(op, "canDetach"))
    return canDetach();
  else if (zx_equal(op, "tickPanes"))
    return tickPanes(zx_number(a));
  else if (zx_equal(op, "transferToOtherPane"))
    transferToOtherPane(a);
  else if (zx_equal(op, "focusFiles"))
    focusFiles();
  else if (zx_equal(op, "paneTabs"))
    return paneTabs(zx_number(a));
  else if (zx_equal(op, "paneTab"))
    return paneTab(zx_number(a));
  else if (zx_equal(op, "paneActive"))
    return zx(paneActive(zx_number(a)));
  return zxv_undefined();
}
