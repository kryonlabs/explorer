// Drive the same controller against live Node workflow objects. Positive
// pointers are wasm string literals, negative indices refer to JS values.
#define NETWORK_TEST
typedef const char *Value;
Value num(double n);
Value zx_bool(int b);
Value zx_text(Value v);
int zx_truth(Value v);
double zx_number(Value v);
int zx_length(Value v);
int zxv_equal(Value a, Value b);
Value zxv_keys(Value v);
Value get(Value o, Value k);
void set(Value o, Value k, Value v);
Value invoke(Value op, int count, Value *args);
#define str(s) (s)
#define at get
#define setAt set
#define zxv_undefined() ((Value)0)
#define args(...)                                                              \
  (Value[]) { __VA_ARGS__ }
#define run(op, ...)                                                           \
  invoke(op, sizeof(args(__VA_ARGS__)) / sizeof(Value), args(__VA_ARGS__))
#define zx_object() run("props", (Value)0)
#define zx_array() run("list", (Value)0)
#define zx_props(...) run("props", __VA_ARGS__)
#define zx_list(...) run("items", __VA_ARGS__)
#define call(...) run("call", __VA_ARGS__)
#define method(...) run("method", __VA_ARGS__)
#define join(...) run("join", __VA_ARGS__)
#include "../src/network-core.c"
