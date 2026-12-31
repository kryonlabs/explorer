static Value transferBatch(Value tasks, Value label, Value reveal) {
  return props("tasks", tasks, "ready", array(), "reserved", object(), "policy",
               str(""), "mergeAll", yes(0), "reveal", reveal, "parents",
               array(), "numbers", object(), "index", num(0), "label", label);
}
static void beginTransfer(Value tasks, Value move, Value reveal) {
  Value action = length(tasks) ? get(at(tasks, 0), "action") : missing;
  Value label = str(eq(action, "restore") ? "Restore"
                    : eq(action, "link")  ? "Create link"
                    : truth(move)         ? "Move"
                                          : "Copy");
  save("pendingTransfer", transferBatch(tasks, label, yes(truth(reveal))));
  continueTransfer();
}

static int resolveTransferReplay(Value job, Value key, Value item) {
  // Undoing a replacement moves the file back, then restores the displaced
  // occupant from Trash. Keep each such pair together through skip and rename.
  // Other compound jobs (e.g. recreating a merged tree) need provider order.
  Value tasks = get(job, "tasks");
  if (!length(tasks))
    return 0;
  // Undo Trash and redo Copy/Restore are standalone restores. Their inverse
  // stores the Trash path, so resolve the original name before asking about
  // collisions or missing folders. Never edit the saved inverse on cancel.
  int restoring = eq(get(at(tasks, 0), "action"), "restore");
  int conflict = restoring;
  for (int i = 0; i < length(tasks); i++) {
    Value task = at(tasks, i);
    if (eq(get(task, "action"), "restore") && !field(task, "emptyOnly") &&
        (restoring || (i && eq(get(at(tasks, i - 1), "action"), "move"))))
      continue;
    if (restoring || !eq(get(task, "action"), "move"))
      return 0;
    if (!conflict)
      conflict = truth(pathExists(get(task, "destination")));
  }
  if (!conflict)
    return 0;

  Value plan = array(), restores = object();
  for (int i = 0; i < length(tasks); i++) {
    Value task = at(tasks, i);
    if (!eq(get(task, "action"), "restore")) {
      push(plan, copyFields(object(), task));
      continue;
    }
    Value info = call(host("filesystem"), props("action", str("trashInfo"),
                                                "path", get(task, "path")));
    if (!field(info, "ok") || !field(info, "path"))
      return 0;
    Value path = get(info, "path");
    if (restoring) {
      Value restore = copyFields(object(), task);
      set(restore, "destination", path);
      push(plan, restore);
    } else {
      if (!same(path, get(at(tasks, i - 1), "path")))
        return 0;
      set(restores, path, task);
    }
  }
  Value batch = transferBatch(plan, get(item, "action"), yes(0));
  set(batch, "restores", restores);
  set(batch, "historyItem", item);
  set(batch, "direction", key);
  save("pendingTransfer", batch);
  continueTransfer();
  return 1;
}

static Value availableCopy(Value batch, Value path, Value link,
                           Value directory) {
  if (same(link, missing))
    link = yes(0);
  if (same(directory, missing))
    directory = yes(0);
  Value folder = call(host("parentPath"), path);
  Value name = call(host("baseName"), path);
  Value number = (truth(get(get(batch, "numbers"), path))
                      ? get(get(batch, "numbers"), path)
                      : num(1));
  // Remember the next suffix for repeated basenames in recursive selections.
  for (int attempt = 0; (attempt < 256); attempt++) {
    Value suffix =
        (same(number, num(1)) ? str("") : join(str(" "), zx_text(number)));
    Value candidate = call(
        host("joinPath"), folder,
        truth(link)
            ? join(str("Link"), zx_text(suffix), str(" to "), zx_text(name))
            : (truth(directory)
                   ? join(zx_text(name), str(" copy"), zx_text(suffix))
                   : duplicateName(name, number)));
    number = num(numberOf(number) + 1);
    if (!truth(get(get(batch, "reserved"), candidate)) &&
        !field(call(host("filesystem"),
                    props("action", str("stat"), "path", candidate)),
               "ok")) {
      set(get(batch, "numbers"), path, number);
      return candidate;
    }
  }
  return str("");
}

void applyConflicts(Value keep) {
  if (!truth(state("pendingTransfer")) ||
      !eq(get(read("dialog"), "kind"), "conflict")) {
    return;
  }
  if (field(read("dialog"), "merge")) {
    set(state("pendingTransfer"), "mergeAll", yes(0));
  }
  set(state("pendingTransfer"), "policy",
      truth(keep) ? str("keep") : str("skip"));
  if (truth(keep) && field(read("dialog"), "value")) {
    // Use the suggestion already reserved for the current prompt.
    set(get(get(state("pendingTransfer"), "tasks"),
            get(state("pendingTransfer"), "index")),
        "destination", get(read("dialog"), "value"));
  }
  continueTransfer();
}

void replaceConflict(Value all) {
  Value batch = state("pendingTransfer");
  Value prompt = read("dialog");
  if ((!truth(batch) || !eq(get(prompt, "kind"), "conflict")) ||
      !field(prompt, "replacement")) {
    return;
  }
  Value task = get(get(batch, "tasks"), get(batch, "index"));
  set(task, "replace", get(prompt, "replacement"));
  set(get(batch, "reserved"), get(prompt, "text"), yes(1));
  push(get(batch, "ready"), task);
  set(batch, "policy", truth(all) ? str("replace") : str(""));
  set(batch, "index", num(numberOf(get(batch, "index")) + 1));
  continueTransfer();
}

void mergeConflict(Value all) {
  if (same(all, missing))
    all = yes(0);
  Value batch = state("pendingTransfer");
  Value prompt = read("dialog");
  if ((!truth(batch) || !eq(get(prompt, "kind"), "conflict")) ||
      !field(prompt, "merge")) {
    return;
  }
  Value problem = expandMerge(batch, prompt);
  if (truth(problem)) {
    write("dialog",
          copyFields(copyFields(object(), prompt), props("note", problem)));
    return;
  }
  if (truth(all)) {
    set(batch, "mergeAll", yes(1));
  }
  continueTransfer();
}

static Value hasParent(Value rows, Value source) {
  for (int row = 0; row < length(rows); row++) {
    Value parent = at(rows, row);
    if (same(get(parent, "id"), optional(get(source, "entry"), str("id"))))
      return yes(1);
  }
  return yes(0);
}
static Value expandMerge(Value batch, Value prompt) {
  Value task = get(get(batch, "tasks"), get(batch, "index"));
  Value source =
      call(host("filesystem"),
           props("action", str("stat"), "path", get(task, "path"), "expected",
                 field(task, "expected") ? get(task, "expected")
                                         : get(prompt, "merge")));
  Value target = call(host("filesystem"),
                      props("action", str("stat"), "path", get(prompt, "text"),
                            "expected", get(prompt, "mergeTarget")));
  if ((((!field(source, "ok") || !field(source, "entry")) ||
        !same(get(get(source, "entry"), "id"), get(prompt, "merge"))) ||
       field(get(source, "entry"), "link")) ||
      !eq(get(get(source, "entry"), "kind"), "directory")) {
    return str("Source folder changed. Restart the transfer.");
  }
  if ((((!field(target, "ok") || !field(target, "entry")) ||
        !same(get(get(target, "entry"), "id"), get(prompt, "mergeTarget"))) ||
       field(get(target, "entry"), "link")) ||
      !eq(get(get(target, "entry"), "kind"), "directory")) {
    return str("Destination folder changed. Restart the transfer.");
  }
  if (truth(hasParent(get(batch, "parents"), source))) {
    return str("This folder contains an ancestor of itself.");
  }
  Value listing = call(host("listDir"), get(task, "path"), yes(1));
  if (!field(listing, "ok")) {
    return (field(listing, "error") ? get(listing, "error")
                                    : str("Could not list the source folder."));
  }
  Value expanded = array();
  for (int i = 0; (i < length(get(listing, "entries"))); i++) {
    Value item = at(get(listing, "entries"), i);
    push(expanded,
         props("action", get(task, "action"), "path",
               call(host("joinPath"), get(task, "path"), get(item, "name")),
               "destination",
               call(host("joinPath"), get(prompt, "text"), get(item, "name")),
               "expected", get(item, "revision")));
  }
  if (eq(get(task, "action"), "move")) {
    push(expanded,
         props("action", str("trash"), "path", get(task, "path"), "expected",
               get(prompt, "merge"), "emptyOnly", yes(1)));
  }
  // Resume siblings after the children, without copying the whole pending
  // batch.
  push(get(batch, "parents"), props("tasks", get(batch, "tasks"), "index",
                                    num(numberOf(get(batch, "index")) + 1),
                                    "id", get(get(source, "entry"), "id")));
  set(batch, "tasks", expanded);
  set(batch, "index", num(0));
  return str("");
}

static Value conflictDetails(Value label, Value entry) {
  Value date = call(host("modifiedLabel"), get(entry, "modified"));
  return join(zx_text(label), str(" · "),
              zx_text(call(host("formatSize"), get(entry, "size"))),
              zx_text(truth(date) ? join(str(" · "), zx_text(date)) : str("")));
}

static void continueTransfer(void) {
  Value batch = state("pendingTransfer");
  if (same(batch, missing)) {
    return;
  }
  while ((numberOf(get(batch, "index")) < length(get(batch, "tasks"))) ||
         length(get(batch, "parents"))) {
    if (numberOf(get(batch, "index")) >= length(get(batch, "tasks"))) {
      Value parent = method(get(batch, "parents"), "pop");
      if (!truth(parent)) {
        break;
      }
      set(batch, "tasks", get(parent, "tasks"));
      set(batch, "index", get(parent, "index"));
      continue;
    }
    Value task = get(get(batch, "tasks"), get(batch, "index"));
    if (field(task, "emptyOnly")) {
      push(get(batch, "ready"), task);
      set(batch, "index", num(numberOf(get(batch, "index")) + 1));
      continue;
    }
    Value destination = get(task, "destination");
    if (same(destination, missing)) {
      return;
    }
    if (eq(get(task, "action"), "move") &&
        same(destination, get(task, "path"))) {
      set(batch, "index", num(numberOf(get(batch, "index")) + 1));
      continue;
    }
    Value existing = call(host("filesystem"),
                          props("action", str("stat"), "path", destination));
    if (truth(get(get(batch, "reserved"), destination)) ||
        field(existing, "ok")) {
      if (eq(get(batch, "policy"), "skip") && !field(batch, "mergeAll")) {
        set(batch, "index", num(numberOf(get(batch, "index")) + 1));
        continue;
      }
      Value next = makeDialog(str("conflict"));
      set(next, "text", destination);
      if (((((!truth(get(get(batch, "reserved"), destination)) &&
              field(existing, "ok")) &&
             field(existing, "entry")) &&
            !eq(get(task, "action"), "link")) &&
           !same(get(task, "path"), destination)) &&
          !same(method(destination, "indexOf",
                       join(zx_text(get(task, "path")), str("/"))),
                num(0))) {
        Value source =
            call(host("filesystem"),
                 props("action", str("stat"), "path", get(task, "path"),
                       "expected", get(task, "expected")));
        Value old = get(existing, "entry");
        if ((((field(source, "ok") && field(source, "entry")) &&
              !same(get(get(source, "entry"), "id"), get(old, "id"))) &&
             !field(get(source, "entry"), "link")) &&
            !field(old, "link")) {
          if ((eq(get(old, "kind"), "directory") &&
               eq(get(get(source, "entry"), "kind"), "directory")) &&
              (eq(get(task, "action"), "copy") ||
               ((eq(get(task, "action"), "move") &&
                 field(host("fileSupport"), "ok")) &&
                field(host("fileSupport"), "trash")))) {
            set(next, "merge", get(get(source, "entry"), "id"));
            set(next, "mergeTarget", get(old, "id"));
            if (field(batch, "mergeAll")) {
              set(next, "note", expandMerge(batch, next));
              if (!field(next, "note")) {
                continue;
              }
            }
          }
          if (((eq(get(old, "kind"), "file") &&
                eq(get(get(source, "entry"), "kind"), "file")) &&
               field(host("fileSupport"), "ok")) &&
              field(host("fileSupport"), "trash")) {
            set(task, "expected", get(get(source, "entry"), "revision"));
            set(next, "replacement", get(old, "revision"));
            set(next, "lines",
                listOf(conflictDetails(str("Existing"), old),
                       conflictDetails(str("Incoming"), get(source, "entry")),
                       str("Replace moves the existing file to Trash.")));
            if (eq(get(batch, "policy"), "replace")) {
              set(task, "replace", get(old, "revision"));
              set(get(batch, "reserved"), destination, yes(1));
              push(get(batch, "ready"), task);
              set(batch, "index", num(numberOf(get(batch, "index")) + 1));
              continue;
            }
          }
        }
      }
      Value automatic = yes(!field(next, "merge") || !field(batch, "mergeAll"));
      if (truth(automatic) && eq(get(batch, "policy"), "skip")) {
        set(batch, "index", num(numberOf(get(batch, "index")) + 1));
        continue;
      }
      Value proposed = availableCopy(batch, destination, missing, missing);
      if ((truth(automatic) && eq(get(batch, "policy"), "keep")) &&
          truth(proposed)) {
        set(task, "destination", proposed);
        continue;
      }
      if (!field(next, "merge")) {
        set(batch, "policy", str(""));
      }
      set(next, "index",
          num(length(get(batch, "tasks")) - numberOf(get(batch, "index"))));
      {
        Value sequence = get(batch, "parents");
        for (int row = 0; row < length(sequence); row++) {
          Value parent = at(sequence, row);
          set(next, "index",
              num(numberOf(get(next, "index")) +
                  (length(get(parent, "tasks")) -
                   numberOf(get(parent, "index")))));
        }
      }
      set(next, "value", proposed);
      write("promptValue",
            truth(proposed) ? call(host("baseName"), proposed) : str(""));
      openDialog(next);
      return;
    }
    set(get(batch, "reserved"), destination, yes(1));
    push(get(batch, "ready"), task);
    set(batch, "index", num(numberOf(get(batch, "index")) + 1));
  }
  Value absent = array();
  Value seen = object();
  {
    Value sequence = get(batch, "ready");
    for (int row = 0; row < length(sequence); row++) {
      Value task = at(sequence, row);
      if (!eq(get(task, "action"), "restore") || !field(task, "destination")) {
        continue;
      }
      Value folder = call(host("parentPath"), get(task, "destination"));
      Value branch = array();
      while (!eq(folder, "/") && !truth(get(seen, folder))) {
        set(seen, folder, yes(1));
        Value entry = call(host("filesystem"),
                           props("action", str("stat"), "path", folder));
        if ((field(entry, "ok") || !eq(get(entry, "error"), "not-found")) ||
            truth(get(get(batch, "reserved"), folder))) {
          break;
        }
        push(branch, folder);
        folder = call(host("parentPath"), folder);
      }
      for (int i = (length(branch) - 1); (i >= 0); i--) {
        push(absent, at(branch, i));
      }
    }
  }
  if (length(absent)) {
    Value next = makeDialog(str("restoreParents"));
    set(next, "names", absent);
    set(next, "title",
        same(num(length(absent)), num(1)) ? str("Recreate missing folder?")
                                          : str("Recreate missing folders?"));
    set(next, "text",
        str("These folders are needed to restore your selection."));
    openDialog(next);
    return;
  }
  submitTransfer(batch);
}

void confirmRestoreParents(void) {
  Value batch = state("pendingTransfer");
  if (!truth(batch) || !eq(get(read("dialog"), "kind"), "restoreParents")) {
    return;
  }
  Value parents = array();
  {
    Value sequence = get(read("dialog"), "names");
    for (int row = 0; row < length(sequence); row++) {
      Value path = at(sequence, row);
      push(parents,
           props("action", str("mkdir"), "path", path, "emptyOnly", yes(1)));
    }
  }
  set(batch, "ready",
      method(method(parents, "slice"), "concat", get(batch, "ready")));
  submitTransfer(batch);
}

static void submitTransfer(Value batch) {
  closeDialog();
  if (same(num(length(get(batch, "ready"))), num(0))) {
    write("status", str("No files transferred"));
  } else if (field(batch, "historyItem")) {
    Value ready = get(batch, "ready"), tasks = array();
    int count = 0;
    for (int i = 0; i < length(ready); i++) {
      Value task = at(ready, i);
      push(tasks, task);
      if (!eq(get(task, "action"), "mkdir"))
        count++;
      Value restore = get(get(batch, "restores"), get(task, "path"));
      if (truth(restore))
        push(tasks, restore);
    }
    runReplay(get(batch, "direction"), get(batch, "historyItem"),
              call(host("startFileJob"), tasks), count);
  } else {
    startOperation(get(batch, "ready"), get(batch, "label"),
                   get(batch, "reveal"));
  }
}

void skipConflict(void) {
  if (same(state("pendingTransfer"), missing) ||
      !eq(get(read("dialog"), "kind"), "conflict")) {
    return;
  }
  set(state("pendingTransfer"), "index",
      num(numberOf(get(state("pendingTransfer"), "index")) + 1));
  continueTransfer();
}

void pastePaths(Value paths, Value cut, Value destination, Value link) {
  if (same(link, missing))
    link = yes(0);
  if (!truth(requireFolder(destination))) {
    return;
  }
  Value tasks = array();
  for (int i = 0; (i < length(paths)); i++) {
    Value path = at(paths, i);
    Value name = call(host("baseName"), path);
    Value fromTrash =
        yes(truth(state("trashFolder")) &&
            same(call(host("parentPath"), path), state("trashFolder")));
    if (truth(fromTrash)) {
      Value info = call(host("filesystem"),
                        props("action", str("trashInfo"), "path", path));
      if (!field(info, "ok") || !field(info, "path")) {
        write("error",
              join(str("Missing original location for "), zx_text(name)));
        return;
      }
      name = call(host("baseName"), get(info, "path"));
    }
    if (!truth(validName(name))) {
      return;
    }
    push(tasks,
         props("action",
               truth(link) ? str("link")
                           : (truth(cut) ? (truth(fromTrash) ? str("restore")
                                                             : str("move"))
                                         : str("copy")),
               "path", path, "destination",
               call(host("joinPath"), destination, name)));
  }
  prepareTransfer(tasks, cut);
}

void sendSelection(Value items, Value paths, Value destination, Value link) {
  if (!same(num(length(items)), num(length(paths)))) {
    return;
  }
  Value tasks = array();
  for (int i = 0; (i < length(items)); i++) {
    Value item = at(items, i);
    push(tasks, props("action", truth(link) ? str("link") : str("copy"), "path",
                      at(paths, i), "destination",
                      call(host("joinPath"), destination, get(item, "name")),
                      "expected", get(item, "revision")));
  }
  prepareTransfer(tasks, yes(0));
}

void transferSelection(Value destination, Value move) {
  if (!truth(requireFolder(destination))) {
    return;
  }
  Value items = targets();
  Value tasks = array();
  for (int i = 0; (i < length(items)); i++) {
    Value item = at(items, i);
    push(tasks,
         props("action",
               truth(move) ? (truth(isTrash()) ? str("restore") : str("move"))
                           : str("copy"),
               "path", entryPath(currentTab(), item), "destination",
               call(host("joinPath"), destination, get(item, "name")),
               "expected", get(item, "revision")));
  }
  prepareTransfer(tasks, move);
}

static void duplicateOrLink(Value link) {
  if (flag("busy") || truth(isTrash())) {
    return;
  }
  Value list = targets();
  Value tasks = array();
  Value names = props("reserved", object(), "numbers", object());
  {
    Value sequence = list;
    for (int row = 0; row < length(sequence); row++) {
      Value entry = at(sequence, row);
      Value path = entryPath(currentTab(), entry);
      Value destination =
          availableCopy(names, path, link, yes(eq(get(entry, "kind"), "dir")));
      if (!truth(destination)) {
        write("error", join(str("Cannot find an unused name for "),
                            zx_text(get(entry, "name"))));
        return;
      }
      set(get(names, "reserved"), destination, yes(1));
      push(tasks, props("action", truth(link) ? str("link") : str("copy"),
                        "path", path, "destination", destination, "expected",
                        get(entry, "revision")));
    }
  }
  startOperation(tasks, truth(link) ? str("Create link") : str("Duplicate"),
                 yes(0));
}

void duplicateSelection(void) { duplicateOrLink(yes(0)); }

void makeLink(void) { duplicateOrLink(yes(1)); }
