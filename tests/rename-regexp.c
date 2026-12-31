#include <assert.h>
#include <zx.h>

#define renameApi(name) zx_import("../src/rename.c", name)
static Value replace(Value rule, Value text) {
  return zx_call(renameApi("bulkName"), text, zx_bool(0), rule, 0);
}
static Value problem(Value rule) {
  return zx_call(renameApi("ruleProblem"), rule);
}
int main(void) {
  Value rule = zx_call(renameApi("renameRule"), "Replace");
  zx_set(rule, "part", "Full name");
  zx_set(rule, "regex", zx_bool(1));
  zx_set(rule, "first", "(");
  assert(zx_equal(problem(rule), "Invalid regular expression."));
  zx_set(rule, "first", "(?<letter>a)(.)");
  zx_set(rule, "second", "$2-$<letter>$$");
  zx_set(rule, "ignoreCase", zx_bool(1));
  assert(zx_equal(problem(rule), ""));
  assert(zx_equal(replace(rule, zx("A🍃aé")), "🍃-A$é-a$"));
  assert(zx_equal(replace(rule, zx("A1")), "1-A$"));
  zx_set(rule, "ignoreCase", zx_bool(0));
  assert(zx_equal(replace(rule, zx("A🍃aé")), "A🍃é-a$"));
  zx_set(rule, "first", "[");
  assert(zx_equal(problem(rule), "Invalid regular expression."));
  zx_set(rule, "first", "(.)");
  zx_set(rule, "second", "[$&]");
  assert(zx_equal(replace(rule, zx("🍃é")), "[🍃][é]"));
  zxv_print(zx("rename-regexp passed"));
  return 0;
}
