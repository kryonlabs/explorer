// The Node tests supply live JS objects. Use wasm32 pointers for literal keys
// and negative handles for JS values so references survive nested callbacks.
#define STORE_TEST
typedef const char *Value;
Value num(double n);
Value zx_bool(int b);
Value zxv_null(void);
int zxv_is_string(Value v);
#define fmin(a, b) __builtin_fmin(a, b)
#define fmax(a, b) __builtin_fmax(a, b)
Value zx_text(Value v);
int zx_truth(Value v);
double zx_number(Value v);
int zx_length(Value v);
int zxv_equal(Value a, Value b);
Value zxv_keys(Value v);
Value get(Value o, Value k);
void set(Value o, Value k, Value v);
Value bind(void (*fn)(Value), Value data);
Value invoke(Value op, int count, Value *args);
#define str(s) (s)
#define zxv_undefined() ((Value)0)
#define args(...)                                                              \
  (Value[]) { __VA_ARGS__ }
#define run(op, ...)                                                           \
  invoke(op, sizeof(args(__VA_ARGS__)) / sizeof(Value), args(__VA_ARGS__))
#define object() run("props", (Value)0)
#define array() run("array", (Value)0)
#define props(...) run("props", __VA_ARGS__)
#define listOf(...) run("list", __VA_ARGS__)
#define call(...) run("call", __VA_ARGS__)
#define method(...) run("method", __VA_ARGS__)
#define join(...) run("join", __VA_ARGS__)
#include "../src/store-core.c"
