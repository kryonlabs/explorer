Value targets(void) {
  Value tab = currentTab();
  Value entries = array();
  for (int i = 0; (i < length(get(tab, "entries"))); i++) {
    if (truth(at(get(tab, "selected"), i))) {
      push(entries, at(get(tab, "entries"), i));
    }
  }
  if ((same(num(length(entries)), num(0)) &&
       (numberOf(get(tab, "focus")) >= 0)) &&
      (numberOf(get(tab, "focus")) < length(get(tab, "entries")))) {
    push(entries, get(get(tab, "entries"), get(tab, "focus")));
  }
  return entries;
}

Value validName(Value name) {
  if (((eq(name, "") || eq(name, ".")) || eq(name, "..")) ||
      (numberOf(method(name, "indexOf", str("/"))) >= 0)) {
    write("error", str("Enter one file or folder name"));
    return yes(0);
  }
  return yes(1);
}

Value createFolder(Value name, Value parent) {
  if (same(parent, missing))
    parent = get(currentTab(), "cwd");
  if (truth(validName(name))) {
    startOperation(listOf(props("action", str("mkdir"), "path",
                                call(host("joinPath"), parent, name))),
                   str("New folder"), yes(0));
  }
  return missing;
}

void createFile(Value name) {
  if (truth(validName(name))) {
    startOperation(
        listOf(props("action", str("create"), "path",
                     call(host("joinPath"), get(currentTab(), "cwd"), name))),
        str("New file"), yes(0));
  }
}

Value renamePreview(void) {
  Value lines = array();
  if (!eq(get(read("dialog"), "kind"), "rename") ||
      (length(state("renameSources")) < 2)) {
    return lines;
  }
  push(lines, str("{n} name · {e} extension · {#} number"));
  push(lines, str("{N} uppercase · {l} lowercase"));
  for (int i = 0; (i < numberOf(num(fmin(3, length(state("renameSources"))))));
       i++) {
    Value item = at(state("renameSources"), i);
    push(lines,
         join(zx_text(get(item, "name")), str(" → "),
              zx_text(call(host("expandedName"), read("promptValue"),
                           get(item, "name"), yes(eq(get(item, "kind"), "dir")),
                           num(i + 1)))));
  }
  return lines;
}

static Value submitRename(Value pattern) {
  Value names = array();
  for (int i = 0; (i < length(state("renameSources"))); i++) {
    Value item = at(state("renameSources"), i);
    push(names, same(num(length(state("renameSources"))), num(1))
                    ? pattern
                    : call(host("expandedName"), pattern, get(item, "name"),
                           yes(eq(get(item, "kind"), "dir")), num(i + 1)));
  }
  return submitRenameNames(state("renameSources"), get(read("dialog"), "names"),
                           names);
}

static Value renameTasks(Value rows, Value paths, Value items) {
  Value out = array();
  for (int row = 0; row < length(rows); row++) {
    Value index = get(at(rows, row), "index");
    Value destination = get(at(rows, row), "destination");
    push(out, props("action", str("rename"), "path", get(paths, index),
                    "destination", destination, "expected",
                    get(get(items, index), "revision")));
  }
  return out;
}
static Value pathExists(Value path) {
  return get(call(host("filesystem"), props("action", str("stat"), "path", path)), "ok");
}
Value submitRenameNames(Value items, Value paths, Value names) {
  if (flag("busy")) {
    return str("Wait for the current file operation to finish");
  }
  if ((!length(items) || !same(num(length(items)), num(length(paths)))) ||
      !same(num(length(items)), num(length(names)))) {
    return str("Select items to rename");
  }
  Value plan = call(host("planRenames"), paths, names, zxv_callback(pathExists));
  if (field(plan, "problem")) {
    return get(plan, "problem");
  }
  Value tasks = renameTasks(get(plan, "steps"), paths, items);
  closeDialog();
  startOperation(tasks, str("Rename"), yes(0));
  return str("");
}

Value isTrashPath(Value path) { return yes(same(path, state("trashFolder"))); }

Value isTrash(void) { return isTrashPath(get(currentTab(), "cwd")); }

Value resolveTrash(void) {
  Value trash = call(host("filesystem"), props("action", str("trashPath")));
  if (!field(trash, "ok")) {
    write("error", get(trash, "message"));
    return str("");
  }
  if (!field(trash, "path")) {
    return str("");
  }
  save("trashFolder", get(trash, "path"));
  return state("trashFolder");
}

void showTrash(void) {
  Value path = resolveTrash();
  if (truth(path)) {
    navigateTracked(path);
  }
}

// A focused row can remain after Unselect All. Destructive commands act only
// on explicit selections, even in Recent and in search results.
static Value selectedTasks(Value action) {
  Value tab = currentTab();
  Value tasks = array();
  for (int i = 0; (i < length(get(tab, "entries"))); i++) {
    if (truth(at(get(tab, "selected"), i))) {
      push(tasks, props("action", action, "path",
                        entryPath(tab, at(get(tab, "entries"), i)), "expected",
                        get(at(get(tab, "entries"), i), "revision")));
    }
  }
  return tasks;
}

void removeFromRecent(void) {
  if (!truth(isRecent()) || flag("busy")) {
    return;
  }
  Value tab = currentTab();
  if (numberOf(method(get(tab, "selected"), "indexOf", yes(1))) < 0) {
    return;
  }
  Value failure = str("");
  for (int i = 0; (i < length(get(tab, "entries"))); i++) {
    if (!truth(at(get(tab, "selected"), i))) {
      continue;
    }
    Value reply = call(host("desktopRequest"),
                       props("op", str("forgetRecent"), "path",
                             entryPath(tab, at(get(tab, "entries"), i))));
    if (!field(reply, "ok")) {
      failure = get(reply, "message");
    }
  }
  save("fileChanges", num(numberOf(state("fileChanges")) + 1));
  write("error", failure);
}

void trashSelected(void) {
  if (truth(isTrash())) {
    askDelete();
    return;
  }
  Value tasks = selectedTasks(str("trash"));
  if (!length(tasks)) {
    return;
  }
  if (flag("confirmTrash")) {
    confirmRemoval(tasks, str("Move to Trash?"));
  } else {
    startOperation(tasks, str("Move to Trash"), yes(0));
  }
}

void restoreSelected(Value show) {
  if (same(show, missing))
    show = yes(0);
  if (!truth(isTrash()) || flag("busy")) {
    return;
  }
  Value items = targets();
  if (!length(items)) {
    return;
  }
  Value tasks = array();
  {
    Value sequence = items;
    for (int row = 0; row < length(sequence); row++) {
      Value item = at(sequence, row);
      if (!field(item, "original")) {
        write("error", join(str("Missing original location for "),
                            zx_text(get(item, "name"))));
        return;
      }
      push(tasks,
           props("action", str("restore"), "path",
                 entryPath(currentTab(), item), "expected",
                 get(item, "revision"), "destination", get(item, "original")));
    }
  }
  beginTransfer(tasks, yes(0), show);
}

static Value restorePaths(Value rows) {
  Value out = array();
  for (int row = 0; row < length(rows); row++) {
    Value item = at(rows, row);
    push(out, entryPath(currentTab(), item));
  }
  return out;
}
void restoreToFolder(void) {
  if (!truth(isTrash()) || flag("busy")) {
    return;
  }
  Value items = targets();
  if (!length(items)) {
    return;
  }
  Value next = makeDialog(str("restoreTo"));
  set(next, "propertyItems", items);
  set(next, "names", restorePaths(items));
  write("promptValue", host("homeDirectory"));
  openDialog(next);
}

static void submitRestoreTo(Value request, Value value) {
  Value destination = resolvePath(host("homeDirectory"), value);
  Value folder = call(host("filesystem"),
                      props("action", str("stat"), "path", destination));
  if (((((!truth(value) || !eq(method(destination, "charAt", num(0)), "/")) ||
         !field(folder, "ok")) ||
        !eq(optional(get(folder, "entry"), str("kind")), "directory")) ||
       field(get(folder, "entry"), "link")) ||
      truth(isTrashPath(destination))) {
    write("dialog",
          copyFields(
              copyFields(object(), request),
              props("note",
                    str("Choose an existing local folder outside Trash."))));
    return;
  }
  Value tasks = array();
  Value items = (field(request, "propertyItems") ? get(request, "propertyItems")
                                                 : array());
  for (int i = 0; (i < length(items)); i++) {
    push(tasks,
         props("action", str("restore"), "path", at(get(request, "names"), i),
               "destination",
               call(host("joinPath"), destination, get(at(items, i), "name")),
               "expected", get(at(items, i), "revision")));
  }
  closeDialog();
  if (length(tasks)) {
    beginTransfer(tasks, yes(0), yes(1));
  }
}

// A drop can come from another application and need not match our selection.
void confirmTrashDrop(Value paths) {
  if (flag("busy") || field(read("dialog"), "kind")) {
    write("error",
          str("Finish the current operation before dropping items in Trash"));
    return;
  }
  Value trash = resolveTrash();
  if (!truth(trash)) {
    return;
  }
  Value tasks = array();
  {
    Value sequence = paths;
    for (int row = 0; row < length(sequence); row++) {
      Value path = at(sequence, row);
      if ((same(path, trash) ||
           truth(method(path, "startsWith", join(zx_text(trash), str("/"))))) ||
          !truth(validName(call(host("baseName"), path)))) {
        write("error", str("Choose items outside Trash"));
        return;
      }
      Value info =
          call(host("filesystem"), props("action", str("stat"), "path", path));
      if (!field(info, "ok") ||
          !truth(optional(get(info, "entry"), str("revision")))) {
        write("error", field(info, "ok")
                           ? join(str("Cannot identify "), zx_text(path))
                           : get(info, "message"));
        return;
      }
      push(tasks, props("action", str("trash"), "path", path, "expected",
                        get(get(info, "entry"), "revision")));
    }
  }
  confirmRemoval(tasks, str("Move to Trash?"));
}

void askDelete(void) {
  confirmRemoval(selectedTasks(truth(isTrash()) ? str("purge") : str("delete")),
                 str("Delete permanently?"));
}

void emptyTrash(void) {
  Value trash = call(host("filesystem"), props("action", str("trashPath")));
  if (!field(trash, "ok")) {
    write("error", get(trash, "message"));
    return;
  }
  if (same(get(trash, "path"), missing)) {
    return;
  }
  save("trashFolder", get(trash, "path"));
  Value listing = call(host("listDir"), state("trashFolder"), yes(1));
  if (!field(listing, "ok")) {
    write("error", get(listing, "error"));
    return;
  }
  Value tasks = array();
  for (int i = 0; (i < length(get(listing, "entries"))); i++) {
    Value entry = at(get(listing, "entries"), i);
    push(tasks,
         props("action", str("purge"), "path",
               call(host("joinPath"), state("trashFolder"), get(entry, "name")),
               "expected", get(entry, "revision")));
  }
  if (same(num(length(tasks)), num(0))) {
    write("status", str("Trash is empty"));
    return;
  }
  confirmRemoval(tasks, str("Empty Trash?"));
}

static Value copiedPaths(Value rows, Value tab) {
  Value out = array();
  for (int row = 0; row < length(rows); row++) {
    Value item = at(rows, row);
    push(out, entryPath(tab, item));
  }
  return out;
}

static Value copiedNames(Value rows) {
  Value out = array();
  for (int row = 0; row < length(rows); row++) {
    Value item = at(rows, row);
    push(out, get(item, "name"));
  }
  return out;
}
void copySelection(Value cut, Value branch) {
  Value tab = currentTab();
  Value items = (truth(branch) ? listOf(branch) : targets());
  if (!length(items)) {
    return;
  }
  Value paths = copiedPaths(items, tab);
  Value result =
      call(host("writeFiles"), paths, truth(cut) ? str("cut") : str("copy"));
  if (!field(result, "ok")) {
    write("error", get(result, "message"));
    return;
  }
  write("clipboard",
        props("mode", truth(cut) ? str("cut") : str("copy"), "cwd",
              truth(branch) ? call(host("parentPath"), at(paths, 0))
                            : get(tab, "cwd"),
              "names", copiedNames(items)));
  write("status", join(zx_text(truth(cut) ? str("Cut ") : str("Copied ")),
                       zx_text(num(length(paths))), str(" items")));
  write("error", str(""));
}
