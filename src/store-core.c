// Store bindings hold live signals, namespace jobs and server replay callbacks.
#ifndef STORE_TEST
#include <zx.h>
#define str(s) zx(s)
#define num(n) zx(n)
#define get zx_get
#define set zx_set
#define object zx_object
#define array zx_array
#define props zx_props
#define listOf zx_list
#define call zx_call
#define method zx_method
#define join zx_join
#define bind zx_bind
#endif
#define truth zx_truth
#define yes zx_bool
#define numberOf zx_number
#define length zx_length
#define same zxv_equal
#define eq(a, s) same(a, str(s))
#define missing zxv_undefined()
#define push(a, v) method(a, "push", v)
#define at(a, i) get(a, num(i))
#define field(o, k) truth(get(o, k))
#define host(k) get(provider, k)
#define read(k) get(host(k), "value")
#define write(k, v) set(host(k), "value", v)
#define flag(k) truth(read(k))
#define state(k) get(privateState, k)
#define save(k, v) set(privateState, k, v)
static Value provider, privateState;
static Value copyFields(Value dest, Value src) {
  Value keys = zxv_keys(src);
  for (int i = 0; i < length(keys); i++) {
    Value key = at(keys, i);
    set(dest, key, get(src, key));
  }
  return dest;
}
void bindStore(Value bindings) {
  provider = bindings;
  privateState = props("undo", array(), "redo", array(), "primary", array(),
                       "confirmed", array(), "direction", str(""));
}
Value makeDialog(Value kind) {
  return props("kind", kind, "value", str(""), "index", num(0), "names",
               array(), "title", str(""), "lines", array(), "text", str(""),
               "note", str(""));
}
void openDialog(Value next) {
  write("dialog", next);
  Value inputs =
      str("location restoreTo folder file document permissions rename conflict "
          "search pattern bookmarkRename remoteName changeGroup");
  if (numberOf(method(inputs, "indexOf", get(next, "kind"))) >= 0)
    call(host("focus"), str("explorer-dialog-input"));
}
void closeDialog(void) {
  call(host("clearTransfer"));
  call(host("stopProperties"));
  write("dialog", makeDialog(str("")));
}
void openInfo(Value title, Value lines) {
  Value next = makeDialog(str("info"));
  set(next, "title", title);
  set(next, "lines", lines);
  write("dialog", next);
}
void showOperations(void) { write("dialog", makeDialog(str("operations"))); }
void recordOperation(Value record) {
  Value log = listOf(record), old = read("operations");
  for (int i = 0; i < length(old) && length(log) < 64; i++)
    push(log, at(old, i));
  write("operations", log);
}
// Local and server operations share one bounded, chronological timeline.
static Value tail(Value stack, int limit) {
  int start = length(stack) - limit;
  return method(stack, "slice", num(start > 0 ? start : 0));
}
void setUndoLimit(Value limit) {
  if (!same(limit, num(16)) && !same(limit, num(32)) && !same(limit, num(64)) &&
      !same(limit, num(128)))
    return;
  write("undoLimit", limit);
  save("undo", tail(state("undo"), numberOf(limit)));
  save("redo", tail(state("redo"), numberOf(limit)));
}
static void appendHistory(Value key, Value item) {
  Value stack = tail(state(key), numberOf(read("undoLimit")) - 1);
  push(stack, item);
  save(key, stack);
}
static Value historyLabel(Value verb, Value stack) {
  if (!length(stack))
    return str("");
  Value item = at(stack, length(stack) - 1), count = get(item, "count");
  return join(verb, str(" "), get(item, "action"), str(" ("), zx_text(count),
              str(same(count, num(1)) ? " item)" : " items)"));
}
static void updateHistory(void) {
  write("undoLabel", historyLabel(str("Undo"), state("undo")));
  write("redoLabel", historyLabel(str("Redo"), state("redo")));
}
void recordServerHistory(Value direction, Value item) {
  if (!truth(direction))
    save("redo", array());
  if (truth(item))
    appendHistory(str(eq(direction, "undo") ? "redo" : "undo"), item);
  updateHistory();
}
static Value verified(Value job) {
  return field(job, "verifiedBytes")
             ? join(str(" · Verified "),
                    call(host("formatSize"), get(job, "verifiedBytes")))
             : str("");
}
static Value jobProgress(Value job, Value label) {
  return join(label, str(" · "), zx_text(get(job, "completed")), str(" of "),
              zx_text(get(job, "total")), str(" · "),
              call(host("formatSize"), get(job, "bytes")), verified(job));
}
static void finishOperation(Value job, Value description) {
  Value results = get(job, "results"), committed = get(job, "committed"),
        errors = array(), paths = array();
  Value reversing = state("reversing"), direction = state("direction");
  int count = 0;
  for (int i = 0; i < length(results); i++) {
    Value result = at(results, i), path = get(result, "path"),
          dest = get(result, "destination");
    if (field(result, "committed"))
      count++;
    if (field(result, "ok") && truth(dest) && !same(path, dest))
      push(paths, dest);
    if (!same(get(result, "message"), missing) &&
        !eq(get(result, "error"), "cancelled"))
      push(errors, join(path, str(" — "), get(result, "message")));
  }
  if (truth(state("reveal"))) {
    save("reveal", yes(0));
    write("revealPaths", paths);
  }
  if (truth(reversing) && !truth(committed))
    appendHistory(direction, reversing);
  // One selected item can generate several inverse tasks.
  if (length(get(job, "inverse"))) {
    Value action = truth(reversing)
                       ? get(reversing, "action")
                       : at(method(description, "split", str(" · ")), 0);
    Value total = truth(reversing) && eq(get(job, "status"), "done")
                      ? get(reversing, "count")
                      : num(count ? count : 1);
    appendHistory(str(eq(direction, "undo") ? "redo" : "undo"),
                  props("local", job, "action", action, "count", total));
  }
  save("reversing", missing);
  if (!truth(direction) && numberOf(committed) > 0)
    save("redo", array());
  updateHistory();
  if (numberOf(committed) > 0) {
    call(host("localFilesChanged"));
    Value tabs = read("tabs"), next = array();
    for (int i = 0; i < length(tabs); i++)
      push(next, call(host("refreshAfterJob"), at(tabs, i)));
    for (int i = 0; i < length(next); i++) {
      Value dir = get(at(next, i), "directory");
      if (truth(dir) && !field(dir, "closed") && !eq(get(dir, "error"), ""))
        push(errors, get(dir, "error"));
    }
    write("tabs", next);
  }
  Value status = join(
      description, str(" · "), get(job, "status"), str(" · "),
      zx_text(committed),
      str(same(committed, num(1)) ? " item processed" : " items processed"),
      verified(job));
  write("status", status);
  write("error", length(errors) ? at(errors, 0) : str(""));
  Value first = at(results, 0), record = status;
  if (truth(first)) {
    record = join(record, str(" · "), get(first, "path"));
    if (field(first, "destination"))
      record = join(record, str(" → "), get(first, "destination"));
  }
  if (length(errors))
    record = join(record, str(" · "), at(errors, 0));
  recordOperation(record);
  if (length(errors) > 1 && !field(read("dialog"), "kind"))
    openInfo(description, errors);
}
static Value copyLabel(Value second) {
  return join(str("Copy · "), get(at(get(second, "tasks"), 0), "path"));
}
static void clearSecond(void) {
  save("second", missing);
  write("secondProgress", str(""));
  write("secondPaused", yes(0));
}
static void advanceSecond(void) {
  Value second = state("second");
  if (!truth(second))
    return;
  Value job = get(second, "job");
  if (eq(get(job, "status"), "running"))
    call(host("stepFileJob"), job, num(4));
  if (eq(get(job, "status"), "running")) {
    write("secondProgress", jobProgress(job, copyLabel(second)));
    return;
  }
  clearSecond();
  finishOperation(job, str("Copy"));
}
static void advanceOperation(void) {
  Value job = state("running");
  if (!truth(job))
    return;
  if (eq(get(job, "status"), "running"))
    call(host("stepFileJob"), job, num(truth(state("second")) ? 4 : 8));
  if (eq(get(job, "status"), "running")) {
    Value progress = jobProgress(job, state("description"));
    write("progress", progress);
    write("status", progress);
    return;
  }
  finishOperation(job, state("description"));
  Value second = state("second");
  save("running", truth(second) ? get(second, "job") : missing);
  save("primary", truth(second) ? get(second, "tasks") : array());
  write("busy", yes(truth(state("running"))));
  write("paused", read("secondPaused"));
  write("progress", read("secondProgress"));
  if (truth(second))
    save("description", copyLabel(second));
  clearSecond();
}
static void reverseLast(int undoing, Value approved);
static void approveDownloads(Value request) {
  reverseLast(field(request, "undoing"), get(request, "item"));
}
static void reverseLast(int undoing, Value approved) {
  Value key = str(undoing ? "undo" : "redo"), stack = state(key);
  if (flag("busy") || flag("serverHistoryPending") || !length(stack))
    return;
  Value item = at(stack, length(stack) - 1);
  if (truth(approved) && !same(approved, item))
    return;
  if (!truth(approved) && field(item, "downloads") &&
      length(get(item, "downloads"))) {
    Value next = makeDialog(str("delete"));
    set(next, "title", str("Delete downloaded copies?"));
    set(next, "names", get(item, "downloads"));
    set(next, "confirmDownloads",
        bind(approveDownloads, props("undoing", yes(undoing), "item", item)));
    openDialog(next);
    return;
  }
  save(key, method(stack, "slice", num(0), num(length(stack) - 1)));
  if (field(item, "server")) {
    if (!truth(call(get(item, "server"), yes(undoing))))
      save(key, stack);
    updateHistory();
    return;
  }
  if (!field(item, "local"))
    return;
  save("direction", key);
  save("description", str(undoing ? "Undo" : "Redo"));
  save("reversing", item);
  save("running", call(host("reverseFileJob"), get(item, "local")));
  write("busy", yes(1));
  advanceOperation();
}
void undo(void) { reverseLast(1, missing); }
void redo(void) { reverseLast(0, missing); }
static int overlaps(Value a, Value b) {
  return same(a, b) || truth(method(a, "startsWith", join(b, str("/")))) ||
         truth(method(b, "startsWith", join(a, str("/"))));
}
// Only independent copies can run concurrently. Replacements, moves and
// overlapping trees stay on the serial conflict-resolution path.
static int independentCopy(Value tasks) {
  Value primary = state("primary");
  if (same(read("copyMode"), num(0)) || !truth(state("running")) ||
      truth(state("second")) || !length(primary) ||
      length(primary) * length(tasks) > 4096)
    return 0;
  Value destinations = object();
  for (int i = 0; i < length(tasks); i++) {
    Value task = at(tasks, i), to = get(task, "destination"),
          path = get(task, "path");
    if (!eq(get(task, "action"), "copy") || !truth(to) ||
        field(task, "replace") || field(destinations, to) || overlaps(to, path))
      return 0;
    set(destinations, to, yes(1));
    for (int j = 0; j < length(primary); j++) {
      Value other = at(primary, j), target = get(other, "destination");
      if (!eq(get(other, "action"), "copy") || !truth(target) ||
          field(other, "replace") || overlaps(target, to) ||
          overlaps(target, path) || overlaps(get(other, "path"), to))
        return 0;
    }
    if (field(
            call(host("filesystem"), props("action", str("stat"), "path", to)),
            "ok"))
      return 0;
  }
  return truth(call(host("allowParallelCopy"), primary, tasks));
}
static Value checkedTasks(Value tasks) {
  int direct = truth(call(host("directCopy"), yes(0)));
  if (!flag("verifyCopies") && !direct)
    return tasks;
  Value out = array();
  for (int i = 0; i < length(tasks); i++) {
    Value task = at(tasks, i), action = get(task, "action");
    if (eq(action, "copy") || eq(action, "move")) {
      task = copyFields(object(), task);
      if (flag("verifyCopies"))
        set(task, "verify", yes(1));
      if (direct && !field(task, "replace"))
        set(task, "direct", yes(1));
    }
    push(out, task);
  }
  return out;
}
void startOperation(Value tasks, Value label, Value reveal) {
  if (truth(reveal))
    save("reveal", yes(1));
  if (flag("busy") || !length(tasks))
    return;
  save("description", label);
  save("direction", str(""));
  write("error", str(""));
  save("primary", eq(label, "Copy") ? tasks : array());
  save("running", call(host("startFileJob"), checkedTasks(tasks)));
  write("busy", yes(1));
  advanceOperation();
}
void cancelSecond(void) {
  if (truth(state("second"))) {
    call(host("cancelFileJob"), get(state("second"), "job"));
    advanceSecond();
  }
}
void pauseSecond(void) {
  if (truth(state("second")))
    write("secondPaused", yes(!flag("secondPaused")));
}
void cancelOperation(void) {
  if (truth(state("running"))) {
    call(host("cancelFileJob"), state("running"));
    advanceOperation();
  }
}
void togglePause(void) {
  if (flag("busy"))
    write("paused", yes(!flag("paused")));
}
void quitWindow(void) {
  if (truth(state("second")))
    call(host("cancelFileJob"), get(state("second"), "job"));
  if (truth(state("running")))
    call(host("cancelFileJob"), state("running"));
  for (int i = 0; i < length(read("tabs")); i++)
    call(host("disposeTab"), at(read("tabs"), i));
  call(host("close"));
}
void removeQueued(Value index) {
  Value kept = array(), queue = read("queued");
  for (int i = 0; i < length(queue); i++)
    if (!same(index, num(i)))
      push(kept, at(queue, i));
  write("queued", kept);
}
void prepareTransfer(Value tasks, Value move) {
  if (field(read("dialog"), "kind") || !length(tasks))
    return;
  if (!flag("busy") && !length(read("queued"))) {
    call(host("beginTransfer"), tasks, move);
    return;
  }
  // Freeze revisions now. Resolve conflicts only at the head of the queue.
  Value saved = array();
  for (int i = 0; i < length(tasks); i++) {
    Value task = at(tasks, i);
    if (!field(task, "expected")) {
      Value path = get(task, "path"),
            source = call(host("filesystem"),
                          props("action", str("stat"), "path", path));
      if (!field(source, "ok") || !field(source, "entry") ||
          !field(get(source, "entry"), "revision")) {
        write("error", field(source, "ok") ? join(str("Cannot queue "), path)
                                           : get(source, "message"));
        return;
      }
      task = copyFields(object(), task);
      set(task, "expected", get(get(source, "entry"), "revision"));
    }
    push(saved, task);
  }
  if (!length(read("queued")) && independentCopy(saved)) {
    Value job = call(host("startFileJob"), checkedTasks(saved));
    save("second", props("job", job, "tasks", saved));
    advanceSecond();
    return;
  }
  Value waiting = method(read("queued"), "slice"),
        label = str(eq(get(at(tasks, 0), "action"), "link") ? "Create link"
                    : truth(move)                           ? "Move"
                                                            : "Copy");
  push(waiting, props("tasks", saved, "move", move, "label", label));
  write("queued", waiting);
}
Value tickOperations(void) {
  int changed = 0;
  if (truth(state("second")) && !flag("secondPaused")) {
    advanceSecond();
    changed = 1;
  }
  if (flag("busy") && !flag("paused")) {
    advanceOperation();
    changed = 1;
  } else if (!flag("busy") && length(read("queued")) &&
             !field(read("dialog"), "kind") && !flag("editingLocation") &&
             !flag("menuIndex") && !flag("context")) {
    Value next = at(read("queued"), 0);
    removeQueued(num(0));
    call(host("beginTransfer"), get(next, "tasks"), get(next, "move"));
    changed = 1;
  }
  return yes(changed);
}
void confirmRemoval(Value tasks, Value title) {
  if (!length(tasks) || flag("busy"))
    return;
  save("confirmed", tasks);
  Value next = makeDialog(str("delete")), names = array();
  set(next, "toTrash", yes(eq(get(at(tasks, 0), "action"), "trash")));
  set(next, "title", title);
  for (int i = 0; i < length(tasks); i++)
    push(names, get(at(tasks, i), "path"));
  set(next, "names", names);
  openDialog(next);
}
void confirmDelete(Value names) {
  Value tasks = state("confirmed");
  save("confirmed", array());
  if (!length(tasks) || length(tasks) != length(names))
    return;
  for (int i = 0; i < length(tasks); i++)
    if (!same(get(at(tasks, i), "path"), at(names, i)))
      return;
  startOperation(tasks,
                 str(eq(get(at(tasks, 0), "action"), "trash")
                         ? "Move to Trash"
                         : "Delete permanently"),
                 yes(0));
}
