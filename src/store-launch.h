void activate(Value index) {
  Value tab = currentTab();
  if ((numberOf(index) < 0) ||
      (numberOf(index) >= length(get(tab, "entries")))) {
    return;
  }
  if (((!truth(host("restricted")) && flag("askScripts")) &&
       truth(canRun(index))) &&
      field(call(host("desktopCapabilities")), "handlers")) {
    Value result = call(host("desktopHandlers"),
                        props("op", str("handlers"), "path",
                              entryPath(tab, get(get(tab, "entries"), index))));
    if (field(result, "ok") &&
        (eq(get(result, "mime"), "application/x-shellscript") ||
         eq(get(result, "mime"), "text/x-shellscript"))) {
      askRun(index);
      return;
    }
  }
  openItems(truth(get(get(tab, "selected"), index))
                ? targets()
                : listOf(get(get(tab, "entries"), index)),
            str(""));
}

static Value followLink(Value entry, Value path) {
  Value result =
      call(host("filesystem"), props("action", str("linkTarget"), "path", path,
                                     "expected", get(entry, "revision")));
  if ((!field(result, "ok") || !field(result, "entry")) ||
      !field(result, "path")) {
    write("error", join(zx_text(path), str(": "),
                        zx_text(field(result, "ok") ? str("No link target")
                                                    : get(result, "message"))));
    return missing;
  }
  Value target = call(host("fileEntry"), get(result, "entry"));
  set(target, "path", get(result, "path"));
  return target;
}

void openPath(Value path) {
  Value info =
      call(host("filesystem"), props("action", str("stat"), "path", path));
  if ((field(info, "ok") && field(info, "entry")) &&
      (field(get(info, "entry"), "link") ||
       eq(get(get(info, "entry"), "kind"), "file"))) {
    Value item = call(host("fileEntry"), get(info, "entry"));
    set(item, "path", path);
    openItems(listOf(item), str(""));
  } else {
    navigateTracked(path);
  }
}

void openSelectedFolders(Value windows) {
  Value tab = currentTab();
  Value paths = array();
  {
    Value sequence = targets();
    for (int row = 0; row < length(sequence); row++) {
      Value entry = at(sequence, row);
      Value path = entryPath(tab, entry);
      Value item = (field(entry, "link") ? followLink(entry, path) : entry);
      if (!truth(item)) {
        return;
      }
      if (eq(get(item, "kind"), "dir")) {
        push(paths, entryPath(tab, item));
      }
    }
  }
  openFolderBatch(paths, windows, missing);
}

Value canOpenWindow(Value path) {
  Value caps = call(host("desktopCapabilities"));
  if (!field(caps, "newWindow") || !truth(path)) {
    return yes(0);
  }
  if (eq(path, "trash:///") || truth(isTrashPath(path))) {
    return get(caps, "devices");
  }
  if (eq(method(path, "charAt", num(0)), "/")) {
    return yes(1);
  }
  if (same(path, host("RECENT"))) {
    return get(caps, "recent");
  }
  if (same(path, host("COMPUTER"))) {
    return get(caps, "devices");
  }
  return yes(field(caps, "network") &&
             (same(path, host("NETWORK")) ||
              truth(call(host("serverAddress"), path))));
}

Value launchFolderWindow(Value path) {
  if (truth(isTrashPath(path))) {
    return call(host("desktopRequest"),
                props("op", str("newWindow"), "uri", str("trash:///")));
  }
  return (eq(method(path, "charAt", num(0)), "/")
              ? call(host("desktopRequest"),
                     props("op", str("newWindow"), "path", path))
              : call(host("desktopRequest"),
                     props("op", str("newWindow"), "uri", path)));
}

static Value hasUnsupportedWindow(Value rows) {
  for (int row = 0; row < length(rows); row++) {
    Value path = at(rows, row);
    if (!truth(canOpenWindow(path)))
      return yes(1);
  }
  return yes(0);
}
void openFolderBatch(Value paths, Value windows, Value confirmed) {
  if (same(confirmed, missing))
    confirmed = yes(0);
  if (!length(paths)) {
    write("error", str("Select folders to open"));
    return;
  }
  if (truth(windows) && truth(hasUnsupportedWindow(paths))) {
    write("error",
          str("These folders cannot be opened in independent windows"));
    return;
  }
  Value request = makeDialog(str("openMany"));
  set(request, "names", paths);
  set(request, "folderTarget", truth(windows) ? str("window") : str("tab"));
  if (!truth(confirmed) && (length(paths) > 5)) {
    set(request, "title",
        join(str("Open "), zx_text(num(length(paths))),
             zx_text(truth(windows) ? str(" windows?") : str(" tabs?"))));
    set(request, "text", str("Each selected folder will open separately."));
    openDialog(request);
  } else {
    launchItems(request);
  }
}

static void openItems(Value items, Value handler) {
  Value tab = currentTab();
  if ((!truth(handler) && same(num(length(items)), num(1))) &&
      truth(isLauncher(at(items, 0)))) {
    askLauncher(at(items, 0));
    return;
  }
  Value request = makeDialog(str("openMany"));
  set(request, "value", handler);
  // Snapshot all paths before changing tabs. Files go to their handlers first.
  Value folders = array();
  for (int i = 0; (i < length(items)); i++) {
    Value item = at(items, i);
    if (field(item, "link")) {
      Value target = followLink(item, entryPath(tab, item));
      if (!truth(target)) {
        return;
      }
      item = target;
    }
    Value path = entryPath(tab, item);
    if (!truth(handler) && eq(get(item, "kind"), "dir")) {
      push(folders, path);
    } else {
      push(get(request, "names"), path);
    }
  }
  set(request, "index", num(length(get(request, "names"))));
  for (int i = 0; (i < length(folders)); i++) {
    push(get(request, "names"), at(folders, i));
  }
  offerOpen(request);
}

static void offerOpen(Value request) {
  if (length(get(request, "names")) > 5) {
    set(request, "title",
        join(str("Open "), zx_text(num(length(get(request, "names")))),
             str(" items?")));
    set(request, "text",
        str("This may open several application windows or tabs."));
    write("dialog", request);
    return;
  }
  launchItems(request);
}

Value isLauncher(Value item) {
  return yes((((eq(get(item, "kind"), "file") && !field(item, "link")) &&
               eq(method(get(item, "name"), "slice", num(-8)), ".desktop")) &&
              !truth(isTrash())) &&
             field(call(host("desktopCapabilities")), "launchers"));
}

void editLauncher(Value index) {
  Value tab = currentTab();
  Value item = get(get(tab, "entries"), index);
  if ((!truth(item) || !truth(isLauncher(item))) ||
      !field(call(host("desktopCapabilities")), "launcherEditor")) {
    return;
  }
  editLauncherAt(entryPath(tab, item), item);
}

static void editLauncherAt(Value path, Value item) {
  Value info =
      call(host("filesystem"), props("action", str("stat"), "path", path));
  if (!field(info, "ok")) {
    write("error", get(info, "message"));
    return;
  }
  if ((!field(item, "revision") ||
       !same(optional(get(info, "entry"), str("revision")),
             get(item, "revision"))) ||
      field(get(info, "entry"), "link")) {
    write("error", str("The launcher changed. Select it again."));
    return;
  }
  Value result = call(host("desktopRequest"),
                      props("op", str("editLauncher"), "path", path));
  write("error", field(result, "ok") ? str("") : get(result, "message"));
}

void chooseLauncherRename(Value edit) {
  Value request = read("dialog");
  if (!eq(get(request, "kind"), "launcherRename") ||
      !field(request, "renameItem")) {
    return;
  }
  if (truth(edit)) {
    closeDialog();
    editLauncherAt(at(get(request, "names"), 0), get(request, "renameItem"));
  } else {
    write("promptValue", get(request, "value"));
    openDialog(copyFields(copyFields(object(), request),
                          props("kind", str("rename"))));
  }
}

static void askLauncher(Value item) {
  Value path = entryPath(currentTab(), item);
  Value review = call(host("inspectLauncher"),
                      props("op", str("inspectLauncher"), "path", path));
  if (!field(review, "ok")) {
    write("error", get(review, "message"));
    return;
  }
  // Folder links open here. Other addresses go to their desktop application.
  if (field(review, "url")) {
    Value local = call(host("localFilePath"), get(review, "url"));
    if (truth(local)) {
      openPath(local);
      return;
    }
    if (truth(call(host("serverAddress"), get(review, "url"))) ||
        truth(virtualName(get(review, "url")))) {
      write("linkedAddress", get(review, "url"));
      return;
    }
  }
  if (field(review, "trusted")) {
    Value result = call(host("desktopRequest"),
                        props("op", str("runLauncher"), "path", path, "version",
                              get(review, "version")));
    write("error", field(result, "ok") ? str("") : get(result, "message"));
    return;
  }
  Value request = makeDialog(str("execute"));
  set(request, "title",
      field(review, "url") ? str("Open this link?")
                           : str("Run this desktop launcher?"));
  set(request, "launcherLink", yes(field(review, "url")));
  set(request, "text", path);
  set(request, "note", get(review, "command"));
  set(request, "value", get(review, "version"));
  write("dialog", request);
}

static Value executable(Value item) {
  return yes(
      ((((eq(get(item, "kind"), "file") && !field(item, "link")) &&
         !same(get(item, "mode"), missing)) &&
        !same(num(((int)numberOf(get(item, "mode"))) & ((int)73)), num(0))) &&
       field(item, "revision")) &&
      !eq(call(host("toLower"), method(get(item, "name"), "slice", num(-8))),
          ".desktop"));
}

Value canRun(Value index) {
  Value tab = currentTab();
  return yes(((((((numberOf(index) >= 0) &&
                  (numberOf(index) < length(get(tab, "entries")))) &&
                 !flag("busy")) &&
                !truth(isTrash())) &&
               (numberOf(selectionCount(get(tab, "selected"))) <= 1)) &&
              truth(executable(get(get(tab, "entries"), index)))) &&
             field(call(host("desktopCapabilities")), "actions"));
}

void askRun(Value index) {
  if (!truth(canRun(index))) {
    return;
  }
  Value tab = currentTab();
  Value item = get(get(tab, "entries"), index);
  Value request = makeDialog(str("execute"));
  set(request, "title", str("Run this program?"));
  set(request, "text", entryPath(tab, item));
  set(request, "value",
      field(item, "revision") ? get(item, "revision") : str(""));
  write("dialog", request);
}

void confirmRun(Value inTerminal, Value trust) {
  if (same(inTerminal, missing))
    inTerminal = yes(0);
  if (same(trust, missing))
    trust = yes(0);
  Value request = read("dialog");
  if (!eq(get(request, "kind"), "execute")) {
    return;
  }
  closeDialog();
  Value path = get(request, "text");
  if (field(request, "note")) {
    Value result = call(host("desktopRequest"),
                        props("op", str("runLauncher"), "path", path, "version",
                              get(request, "value"), "trust", trust));
    write("error", field(result, "ok") ? str("") : get(result, "message"));
    return;
  }
  Value info =
      call(host("filesystem"), props("action", str("stat"), "path", path));
  if (((!field(info, "ok") || !field(info, "entry")) ||
       !same(get(get(info, "entry"), "revision"), get(request, "value"))) ||
      !truth(executable(call(host("fileEntry"), get(info, "entry"))))) {
    reload();
    write("error",
          field(info, "ok")
              ? str("The program changed. Select it again before running.")
              : get(info, "message"));
    return;
  }
  Value folder = call(host("parentPath"), path);
  Value argv =
      (truth(inTerminal) ? listOf(str("terminal"), str("--working-directory"),
                                  folder, str("--hold"), str("--execute"), path)
                         : listOf(path));
  Value result = call(host("desktopRequest"),
                      props("op", str("action"), "path", folder, "argv", argv));
  write("error", field(result, "ok") ? str("") : get(result, "message"));
}

void confirmOpen(void) {
  Value request = read("dialog");
  if (!eq(get(request, "kind"), "openMany")) {
    return;
  }
  closeDialog();
  launchItems(request);
}

static void launchItems(Value request) {
  Value failure = str("");
  for (int i = 0; (i < length(get(request, "names"))); i++) {
    Value path = at(get(request, "names"), i);
    if (i < numberOf(get(request, "index"))) {
      if (truth(host("restricted"))) {
        if (!truth(host("guestApps"))) {
          failure = str("Application handlers unavailable in this namespace");
        } else if (!field(request, "value") &&
                   same(get(request, "index"), num(1))) {
          call(host("chooseGuest"), listOf(path), str("automatic"));
        } else if (!truth(
                       call(host("tryLaunch"), path, get(request, "value")))) {
          failure = join(str("Cannot open in this namespace: "), zx_text(path));
        }
        continue;
      }
      Value result = (field(request, "value")
                          ? call(host("desktopRequest"),
                                 props("op", str("open"), "path", path,
                                       "handler", get(request, "value")))
                          : call(host("desktopRequest"),
                                 props("op", str("open"), "path", path)));
      if (!field(result, "ok") && !truth(failure)) {
        failure =
            join(zx_text(path), str(": "), zx_text(get(result, "message")));
      }
    } else if (eq(get(request, "folderTarget"), "window")) {
      Value result = launchFolderWindow(path);
      if (!field(result, "ok") && !truth(failure)) {
        failure =
            join(zx_text(path), str(": "), zx_text(get(result, "message")));
      }
    } else {
      if (!field(request, "folderTarget") &&
          same(num(length(get(request, "names"))), num(1))) {
        navigateTracked(path);
      } else {
        openFolderTab(path);
      }
      if (flag("error") && !truth(failure)) {
        failure = read("error");
      }
    }
  }
  write("error", failure);
}

static void previewEntry(Value entry, Value path) {
  Value reply =
      call(host("filesystem"), props("action", str("text"), "path", path,
                                     "expected", get(entry, "revision")));
  if (!field(reply, "ok")) {
    openInfo(get(entry, "name"), listOf(join(str("Path: "), zx_text(path)),
                                        join(str("Reading failed: "),
                                             zx_text(get(reply, "message")))));
    return;
  }
  Value full =
      (same(get(reply, "text"), missing) ? str("") : get(reply, "text"));
  if (same(num(length(full)), num(0))) {
    openInfo(get(entry, "name"),
             listOf(join(str("Path: "), zx_text(path)), str("Empty file")));
    return;
  }
  Value next = makeDialog(str("preview"));
  set(next, "title", get(entry, "name"));
  set(next, "text", method(full, "slice", num(0), host("PREVIEW_LIMIT")));
  set(next, "note",
      (length(full) > numberOf(host("PREVIEW_LIMIT")))
          ? str("Showing the first 64 KiB")
          : str(""));
  write("dialog", next);
  call(host("focus"), str("explorer-preview"));
}

void previewFocused(void) {
  Value tab = currentTab();
  if (same(num(length(get(tab, "entries"))), num(0))) {
    return;
  }
  Value entry = get(get(tab, "entries"), get(tab, "focus"));
  previewEntry(entry, entryPath(tab, entry));
}
