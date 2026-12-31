// The Node tests supply live JS objects. Use wasm32 pointers for literal keys
// and negative handles for JS values so references survive nested callbacks.
#define EXPLORER_CONTROLLER_TEST
#define desktopOperation(name) zx_import("ziran/desktop/client.c", name)
#define desktopCapabilitiesFn() desktopOperation("desktopCapabilities")
typedef const char *Value;
double zxv_now(void);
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
#define bind zx_bind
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
Value zx_import(Value module, Value key);
Value zx_signal(Value initial);
Value callback(int index, Value data, int bound);
#define zxv_callback(fn) callback((int)(fn), 0, 0)
#define zx_bind(fn, data) callback((int)(fn), data, 1)
#define ZXV_OBJECT 1
Value zxv_read_data(Value app, Value key, Value initial);
void zxv_write_data(Value app, Value key, Value data);
Value zxv_json_parse_safe(Value text);
Value zxv_json_stringify(Value data);
int zxv_is_array(Value data);
int zxv_value_type(Value data);
Value zxv_decode_component(Value name);
void zxv_focus(Value id);
Value zxv_close(void);
void zxv_awaitable_react(Value result, Value done, Value failed, Value state);
Value zx_protect(Value fn, Value path, Value id);
