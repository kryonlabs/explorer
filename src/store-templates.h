void toggleTemplateHelp(void) {
  write("explainTemplates", yes(!flag("explainTemplates")));
  call(host("writeData"), str("explorer"), str("explain-templates"),
       flag("explainTemplates") ? str("1") : str("0"));
}

void visitTemplates(void) {
  if (!truth(host("templateFolder"))) {
    return;
  }
  Value folder = call(host("filesystem"), props("action", str("stat"), "path",
                                                host("templateFolder")));
  if (!field(folder, "ok") && !eq(get(folder, "error"), "not-found")) {
    write("error", get(folder, "message"));
    return;
  }
  if (field(folder, "ok") &&
      !eq(optional(get(folder, "entry"), str("kind")), "directory")) {
    write("error",
          join(zx_text(host("templateFolder")), str(" is not a folder")));
    return;
  }
  if (field(folder, "ok") && !flag("explainTemplates")) {
    navigateTracked(host("templateFolder"));
    return;
  }
  Value next = makeDialog(str("aboutTemplates"));
  set(next, "title",
      field(folder, "ok") ? str("Document templates")
                          : str("Create the Templates folder?"));
  set(next, "value", host("templateFolder"));
  set(next, "text",
      field(folder, "ok") ? str("Open folder") : str("Create folder"));
  set(next, "index", field(folder, "ok") ? num(0) : num(1));
  openDialog(next);
}

void confirmTemplates(void) {
  Value request = read("dialog");
  if ((!eq(get(request, "kind"), "aboutTemplates") ||
       !same(get(request, "value"), host("templateFolder"))) ||
      !truth(host("templateFolder"))) {
    return;
  }
  if (field(request, "index") && flag("busy")) {
    return;
  }
  closeDialog();
  if (field(request, "index")) {
    startOperation(
        listOf(props("action", str("mkdir"), "path", host("templateFolder"))),
        str("Create Templates folder"), yes(0));
    if (flag("busy") || flag("error")) {
      return;
    }
  }
  navigateTracked(host("templateFolder"));
}

static int documentDestination(void) {
  Value cwd = get(currentTab(), "cwd");
  return truth(get(host("mountedParents"), cwd)) || truth(requireFolder(cwd));
}

void chooseTemplate(void) {
  if (!documentDestination()) {
    return;
  }
  Value path = host("templateFolder");
  if (!truth(path)) {
    openInfo(
        str("Document templates"),
        listOf(
            str("The Templates folder is disabled in your desktop settings.")));
    return;
  }
  browseTemplates(path, num(0));
}

static Value templateEntries(Value rows) {
  Value out = array();
  for (int row = 0; row < length(rows); row++) {
    Value item = at(rows, row);
    if (!field(item, "link") &&
        (eq(get(item, "kind"), "file") || eq(get(item, "kind"), "dir")))
      push(out, at(rows, row));
  }
  return out;
}
static Value templateListing(Value path, Value offset, int menu) {
  Value listing = call(host("listDir"), path, yes(0));
  Value next = makeDialog(str("templates"));
  set(next, "value", path);
  set(next, "title",
      same(path, host("templateFolder")) ? str("Choose a template")
                                         : call(host("baseName"), path));
  Value items =
      call(host("sortedEntries"), templateEntries(get(listing, "entries")),
           str("name"), yes(0));
  Value size = menu ? num(length(items)) : read("templatePageSize");
  set(next, "index", (numberOf(offset) < length(items)) ? offset : num(0));
  if (!field(listing, "ok")) {
    set(next, "text", get(listing, "error"));
  } else if (!length(items)) {
    set(next, "text", str("This folder has no templates."));
  }
  if ((numberOf(get(next, "index")) + numberOf(size)) < length(items)) {
    set(next, "note", str("more"));
  }
  for (int i = numberOf(get(next, "index"));
       (i < numberOf(num(fmin(length(items),
                              numberOf(get(next, "index")) + numberOf(size)))));
       i++) {
    Value item = at(items, i);
    push(get(next, "names"),
         join(zx_text(get(item, "name")),
              zx_text(eq(get(item, "kind"), "dir") ? str("/") : str(""))));
    push(get(next, "lines"),
         field(item, "revision") ? get(item, "revision") : str(""));
  }
  return next;
}

Value menuTemplates(Value path) {
  return truth(path) ? templateListing(path, num(0), 1)
                     : makeDialog(str("templates"));
}

static void browseTemplates(Value path, Value offset) {
  Value next = templateListing(path, offset, 0);
  if (same(path, host("templateFolder")) && !length(get(next, "names"))) {
    openInfo(str("Document templates"),
             listOf(join(str("Add a file to "), zx_text(path),
                         str(" to use it as a template.")),
                    get(next, "text")));
    return;
  }
  write("dialog", next);
}

void templatePage(Value direction) {
  Value menu = read("dialog");
  if (!eq(get(menu, "kind"), "templates")) {
    return;
  }
  if (same(direction, num(0))) {
    if (!same(get(menu, "value"), host("templateFolder"))) {
      browseTemplates(call(host("parentPath"), get(menu, "value")), num(0));
    }
    return;
  }
  browseTemplates(get(menu, "value"),
                  num(fmax(0, numberOf(get(menu, "index")) +
                                  (numberOf(direction) *
                                   numberOf(read("templatePageSize"))))));
}

static void nameTemplate(Value templates, Value index) {
  if (!eq(get(templates, "kind"), "templates") ||
      same(get(get(templates, "names"), index), missing)) {
    return;
  }
  Value name = get(get(templates, "names"), index);
  if (truth(method(name, "endsWith", str("/")))) {
    browseTemplates(call(host("joinPath"), get(templates, "value"),
                         method(name, "slice", num(0), num(-1))),
                    num(0));
    return;
  }
  Value next = makeDialog(str("document"));
  set(next, "value", call(host("joinPath"), get(templates, "value"), name));
  set(next, "text", get(get(templates, "lines"), index));
  write("promptValue", get(get(templates, "names"), index));
  openDialog(next);
}

void nameDocument(Value index) { nameTemplate(read("dialog"), index); }

void chooseMenuTemplate(Value templates, Value index) {
  if (documentDestination())
    nameTemplate(templates, index);
}
