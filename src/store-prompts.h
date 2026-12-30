static Value renamePaths(Value rows, Value tab) {
  Value out = array();
  for (int row = 0; row < length(rows); row++) {
    Value entry = at(rows, row);
    push(out, entryPath(tab, entry));
  }
  return out;
}
void openPrompt(Value kind, Value initial, Value branch) {
  Value parent =
      (truth(optional(branch, str("path"))) ? optional(branch, str("path"))
                                            : get(currentTab(), "cwd"));
  if (((eq(kind, "file") || eq(kind, "folder")) ||
       ((eq(kind, "search") && !truth(isRecent())) &&
        !truth(get(host("mountedParents"), get(currentTab(), "cwd"))))) &&
      !truth(requireFolder(parent))) {
    return;
  }
  Value next = makeDialog(kind);
  if (eq(get(next, "kind"), "folder")) {
    set(next, "text", parent);
  }
  if (eq(kind, "search") && field(currentTab(), "searching")) {
    initial = get(currentTab(), "searchQuery");
  }
  if (eq(kind, "rename")) {
    save("renameSources", truth(branch) ? listOf(branch) : targets());
    if (same(num(length(state("renameSources"))), num(0)) ||
        (!truth(branch) && truth(isTrash()))) {
      return;
    }
    Value tab = currentTab();
    set(next, "names", renamePaths(state("renameSources"), tab));
    initial = (same(num(length(state("renameSources"))), num(1))
                   ? get(at(state("renameSources"), 0), "name")
                   : str("{n}-{#}{e}"));
    if (same(num(length(state("renameSources"))), num(1))) {
      Value item = at(state("renameSources"), 0);
      set(next, "textSelection",
          call(host("renameSelection"), initial,
               yes(eq(get(item, "kind"), "dir"))));
      if (truth(isLauncher(item)) &&
          field(call(host("desktopCapabilities")), "launcherEditor")) {
        set(next, "kind", str("launcherRename"));
        set(next, "renameItem", item);
        set(next, "value", initial);
        write("dialog", next);
        return;
      }
    }
  }
  write("promptValue", initial);
  set(next, "value", initial);
  write("dialog", next);
  call(host("focus"), str("explorer-dialog-input"));
}

void openBookmarkRename(Value index) {
  if ((numberOf(index) < 0) || (numberOf(index) >= length(read("bookmarks")))) {
    return;
  }
  write("promptValue", bookmarkLabel(get(read("bookmarks"), index), yes(1)));
  Value next = makeDialog(str("bookmarkRename"));
  set(next, "value", read("promptValue"));
  set(next, "index", index);
  write("dialog", next);
  call(host("focus"), str("explorer-dialog-input"));
}

void commitPrompt(Value value) {
  Value current = read("dialog");
  if (eq(get(current, "kind"), "")) {
    return;
  }
  if (eq(get(current, "kind"), "restoreTo")) {
    submitRestoreTo(current, value);
    return;
  }
  if (eq(get(current, "kind"), "conflict") &&
      !same(state("pendingTransfer"), missing)) {
    if (!truth(validName(value))) {
      Value retry = makeDialog(str("conflict"));
      set(retry, "text", get(current, "text"));
      set(retry, "lines", get(current, "lines"));
      set(retry, "merge", get(current, "merge"));
      set(retry, "mergeTarget", get(current, "mergeTarget"));
      set(retry, "replacement", get(current, "replacement"));
      set(retry, "value", get(current, "value"));
      set(retry, "index", get(current, "index"));
      set(retry, "note", read("error"));
      openDialog(retry);
      return;
    }
    set(get(get(state("pendingTransfer"), "tasks"),
            get(state("pendingTransfer"), "index")),
        "destination",
        call(host("joinPath"), call(host("parentPath"), get(current, "text")),
             value));
    continueTransfer();
    return;
  }
  if (eq(get(current, "kind"), "changeGroup")) {
    changeGroup(current, value);
    return;
  }
  if (eq(get(current, "kind"), "permissions")) {
    if (field(current, "remoteItems")) {
      return;
    }
    Value tasks = permissionChanges(current, value);
    if (!truth(tasks)) {
      return;
    }
    closeDialog();
    startOperation(tasks, str("Change permissions"), yes(0));
    return;
  }
  if (eq(get(current, "kind"), "rename")) {
    Value problem = submitRename(value);
    if (!eq(problem, "")) {
      Value retry = makeDialog(str("rename"));
      set(retry, "names", get(current, "names"));
      set(retry, "note", problem);
      write("dialog", retry);
      call(host("focus"), str("explorer-dialog-input"));
    }
    return;
  }
  closeDialog();
  if (eq(get(current, "kind"), "location")) {
    navigateTracked(resolvePath(get(currentTab(), "cwd"), value));
  } else if (eq(get(current, "kind"), "folder")) {
    createFolder(value, get(current, "text"));
  } else if (eq(get(current, "kind"), "file")) {
    createFile(value);
  } else if (eq(get(current, "kind"), "document") && truth(validName(value))) {
    startOperation(
        listOf(props("action", str("copy"), "path", get(current, "value"),
                     "destination",
                     call(host("joinPath"), get(currentTab(), "cwd"), value),
                     "expected", get(current, "text"))),
        str("Create document"), yes(0));
  } else if (eq(get(current, "kind"), "search")) {
    runSearch(value, missing);
  } else if (eq(get(current, "kind"), "pattern")) {
    selectPattern(value, yes(field(current, "patternAccents")),
                  yes(field(current, "patternCase")));
  } else if (eq(get(current, "kind"), "bookmarkRename")) {
    renameBookmark(get(current, "index"), value);
  }
}

// Catfish searches local folders, including file contents, in its own window.
Value canSearchWithCatfish(void) {
  return yes(field(call(host("desktopCapabilities")), "catfish") &&
             truth(method(get(currentTab(), "cwd"), "startsWith", str("/"))));
}

void searchWithCatfish(Value query) {
  Value path = get(currentTab(), "cwd");
  Value argv = listOf(str("catfish"), join(str("--path="), zx_text(path)));
  if (truth(query)) {
    method(argv, "push", str("--start"), query);
  }
  closeDialog();
  Value result = call(host("desktopRequest"),
                      props("op", str("action"), "path", path, "argv", argv,
                            "startupName", str("Catfish")));
  if (!field(result, "ok")) {
    write("error",
          join(str("Cannot open Catfish: "), zx_text(get(result, "message"))));
  }
}

Value pendingCapabilities(void) {
  Value pending = array();
  Value caps = call(host("desktopCapabilities"));
  if (!field(caps, "icons")) {
    push(pending, str("System icons"));
  }
  if (!field(caps, "thumbnails")) {
    push(pending, str("Thumbnails"));
  }
  if (!truth(host("guestApps")) && !field(caps, "handlers")) {
    push(pending, str("Application handlers"));
  }
  if (!field(caps, "terminal")) {
    push(pending, str("Open Terminal here"));
  }
  Value fs = call(host("filesystem"), props("action", str("capabilities")));
  if (!field(fs, "ok") || !field(fs, "trash")) {
    push(pending, str("Trash and restore"));
  }
  if (!field(fs, "ok") || !field(fs, "watch")) {
    push(pending, str("Watch folders"));
  }
  return pending;
}
