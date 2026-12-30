#include <zx.h>
// Serialize at the element boundary. Replay events on the actual C handlers.
static Value handlers;
static Value record(Value tag, Value props, Value children) {
  Value keys = zx_list("onClick", "onInput", "onCancel");
  for (int i = 0; i < zx_length(keys); i++) {
    Value key = zx_get(keys, i), fn = zx_get(props, key);
    if (zx_truth(fn)) {
      zx_set(props, key, zx_length(handlers));
      zx_method(handlers, "push", fn);
    }
  }
  return zx_props("type", tag, "props", props, "children", children);
}
static Value dialogNode(Value name, Value props) {
  Value attrs = zx_object();
  if (zx_truth(zx_get(props, "onCancel")))
    zx_set(attrs, "onCancel", zx_get(props, "onCancel"));
  return record(name, attrs, zx_get(props, "children"));
}
#define markNode(t, p, c) record(zx(t), p, c)
#define surface(t, p) dialogNode(zx(t), p)
#include "../src/marks.c"
Value fixture(Value request, Value host) {
  Value op = get(request, "op"), a = get(request, "args");
  if (eq(op, "decodeMarks"))
    return decodeMarks(get(a, 0));
  if (eq(op, "lookupMark"))
    return lookupMark(get(a, 0), get(a, 1), get(a, 2), get(a, 3));
  if (eq(op, "markStyle"))
    return markStyle(get(a, 0), get(a, 1));
  if (eq(op, "emblemText"))
    return emblemText(get(a, 0), get(a, 1));
  if (eq(op, "beginMarks"))
    return beginMarks(get(a, 0), get(a, 1), get(a, 2), get(a, 3));
  if (eq(op, "mergeMarks"))
    return mergeMarks(get(a, 0), get(a, 1));
  if (eq(op, "badgeBatch")) {
    Value cache = get(a, 0),
          paths = badgeBatch(cache, get(a, 1), get(a, 2), get(a, 3), get(a, 4),
                             get(a, 5));
    return zx_props("cache", cache, "paths", paths);
  }
  handlers = zx_array();
  Value tree = marksView(host), index = get(request, "index");
  if (!zxv_is_number(index))
    return tree;
  zx_call(get(handlers, index), get(request, "event"));
  return zx_null();
}
