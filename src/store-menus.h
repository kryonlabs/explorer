// Dialog helpers
// ---------------------------------------------------------------
Value insideTrash(Value path) {
  return yes(truth(state("trashFolder")) &&
             (same(path, state("trashFolder")) ||
              truth(method(path, "startsWith",
                           join(zx_text(state("trashFolder")), str("/"))))));
}

// A watch can reorder the tree while a menu is open. Keep the original target.
void openTreeMenu(Value x, Value y, Value path) {
  Value branch = inspectFolder(path);
  if (truth(branch)) {
    write("context", props("x", x, "y", y, "index", num(-1), "scope",
                           str("tree"), "branch", branch));
  }
}

Value inspectFolder(Value path) {
  if ((field(host("fileSupport"), "ok") &&
       field(host("fileSupport"), "trash")) &&
      !truth(state("trashFolder"))) {
    resolveTrash();
  }
  Value info =
      call(host("filesystem"), props("action", str("stat"), "path", path));
  if ((!field(info, "ok") ||
       !eq(optional(get(info, "entry"), str("kind")), "directory")) ||
      field(get(info, "entry"), "link")) {
    write("error", field(info, "ok") ? join(str("Folder no longer available: "),
                                            zx_text(path))
                                     : get(info, "message"));
    return missing;
  }
  return copyFields(
      copyFields(object(), call(host("fileEntry"), get(info, "entry"))),
      props("name", call(host("baseName"), path), "path", path));
}

void sidebarFolderAction(Value id, Value branch) {
  Value path = get(branch, "path");
  if (!truth(path)) {
    return;
  }
  if (eq(id, "open")) {
    navigateTracked(path);
  } else if (eq(id, "new")) {
    openFolderTab(path);
  } else if (eq(id, "window")) {
    openFolderBatch(listOf(path), yes(1), missing);
  } else if (eq(id, "bookmark")) {
    addFolderBookmarks(listOf(path));
  } else if (eq(id, "properties")) {
    showProperties(listOf(branch));
  } else if (eq(id, "terminal")) {
    openTerminalAt(path);
  } else if (eq(id, "folder")) {
    openPrompt(str("folder"), str("New Folder"), branch);
  } else if (!eq(path, "/") && !truth(insideTrash(path))) {
    if (eq(id, "cut") || eq(id, "copy")) {
      copySelection(yes(eq(id, "cut")), branch);
    } else if (eq(id, "rename")) {
      openPrompt(str("rename"), get(branch, "name"), branch);
    } else if (eq(id, "trash") && field(branch, "revision")) {
      confirmRemoval(listOf(props("action", str("trash"), "path", path,
                                  "expected", get(branch, "revision"))),
                     str("Move to Trash?"));
    }
  }
}

static Value applicationChoices(Value item, Value remote, int limit) {
  if (truth(host("restricted")) ||
      !field(call(host("desktopCapabilities")), "handlers"))
    return missing;
  // The File menu also offers applications for a single local directory.
  // A directory still opens in the current tab by default.
  int folder = !limit && truth(item) && eq(get(item, "kind"), "dir");
  if (!truth(optional(remote, str("file"))) &&
      (!truth(item) || (!folder && !eq(get(item, "kind"), "file")) ||
       field(item, "link") || truth(isTrash()) || truth(isLauncher(item)) ||
       length(targets()) != 1))
    return missing;
  Value path =
      truth(remote) ? get(remote, "uri") : entryPath(currentTab(), item);
  Value apps = call(host("desktopHandlers"),
                    truth(remote) ? props("op", str("handlers"), "uri", path)
                                  : props("op", str("handlers"), "path", path));
  if (!field(apps, "ok"))
    return missing;
  Value alternatives = array(), defaults = str(""),
        sequence = get(apps, "handlers");
  for (int row = 0; row < length(sequence); row++) {
    Value app = at(sequence, row);
    if (!folder && same(get(app, "id"), get(apps, "defaultHandler")))
      defaults = get(app, "name");
    else if (!limit || length(alternatives) < limit)
      push(alternatives, app);
  }
  return props("path", path, "defaults", defaults, "alternatives", alternatives,
               "remote", remote);
}

Value fileApplications(Value remote) {
  if (truth(remote))
    return applicationChoices(missing, remote, 0);
  Value selected = targets();
  return length(selected) == 1 ? applicationChoices(at(selected, 0), missing, 0)
                               : missing;
}

void openContextMenu(Value x, Value y, Value index, Value scope,
                     Value remoteDocument) {
  if (same(scope, missing))
    scope = str("files");
  Value menu = props("x", x, "y", y, "index", index, "scope", scope);
  Value item =
      eq(scope, "files") ? get(get(currentTab(), "entries"), index) : missing;
  Value choices = applicationChoices(item, remoteDocument, 3);
  if (truth(choices))
    set(menu, "applications", choices);
  write("context", menu);
}

void openWithApplication(Value path, Value handler) {
  if (truth(host("restricted"))) {
    return;
  }
  Value result = call(host("desktopRequest"), props("op", str("open"), "path",
                                                    path, "handler", handler));
  write("error", field(result, "ok") ? str("") : get(result, "message"));
}

void closeContextMenu(void) { write("context", zxv_null()); }

void setMenuIndex(Value index) { write("menuIndex", index); }

void toggleSidebar(void) {
  write("sidebarVisible", yes(!flag("sidebarVisible")));
}

void toggleMenubar(void) {
  write("menubarVisible", yes(!flag("menubarVisible")));
}

void toggleLocationBar(Value mode) {
  write("locationBar", same(read("locationBar"), mode) ? str("hidden") : mode);
}
