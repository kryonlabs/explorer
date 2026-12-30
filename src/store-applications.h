Value canChooseApplication(void) {
  return (truth(host("restricted"))
              ? host("guestApps")
              : get(call(host("desktopCapabilities")), "choose"));
}

void selectGuestApplication(Value app) {
  Value current = read("dialog");
  if (!eq(get(current, "kind"), "guestChooser")) {
    return;
  }
  closeDialog();
  if (field(current, "chooseDefault")) {
    askDefault(at(get(current, "names"), 0), app);
  } else {
    Value next = makeDialog(str("openMany"));
    set(next, "names", get(current, "names"));
    set(next, "index", num(length(get(next, "names"))));
    set(next, "value", get(app, "id"));
    offerOpen(next);
  }
}

static void askDefault(Value path, Value app) {
  Value next = makeDialog(str("defaultApp"));
  set(next, "title",
      join(str("Always open files of this type with "),
           zx_text(get(app, "name")), str("?")));
  set(next, "text", path);
  set(next, "value", get(app, "id"));
  write("dialog", next);
}

void openWith(Value changeDefault, Value explicitItems) {
  if (same(changeDefault, missing))
    changeDefault = yes(0);
  Value entry = (truth(explicitItems) ? explicitItems : selectedEntry());
  if (same(entry, missing)) {
    return;
  }
  Value item =
      (field(entry, "link") ? followLink(entry, entryPath(currentTab(), entry))
                            : entry);
  if (!truth(item)) {
    return;
  }
  Value path = entryPath(currentTab(), item);
  if (truth(host("restricted"))) {
    Value paths = array();
    {
      Value sequence = (truth(changeDefault) ? listOf(item) : targets());
      for (int row = 0; row < length(sequence); row++) {
        Value target = at(sequence, row);
        Value original = entryPath(currentTab(), target);
        Value file =
            (field(target, "link") ? followLink(target, original) : target);
        if (!truth(file)) {
          return;
        }
        push(paths, entryPath(currentTab(), file));
      }
    }
    call(host("chooseGuest"), paths,
         truth(changeDefault) ? str("default") : str("open"));
    return;
  }
  Value choice = call(host("chooseHandler"),
                      props("op", str("choose"), "path", path, "offerDefault",
                            yes(!truth(changeDefault))));
  if (!field(choice, "ok")) {
    if (!eq(get(choice, "error"), "cancelled")) {
      write("error", get(choice, "message"));
    }
    return;
  }
  if (truth(changeDefault)) {
    askDefault(path, get(choice, "handler"));
  } else {
    openItems(targets(), get(get(choice, "handler"), "id"));
  }
}

void confirmDefault(void) {
  Value current = read("dialog");
  if (!eq(get(current, "kind"), "defaultApp")) {
    return;
  }
  closeDialog();
  if (truth(host("restricted"))) {
    call(host("setGuestDefault"), get(current, "text"), get(current, "value"));
    return;
  }
  Value result =
      (truth(optional(get(current, "remoteItems"), str("length")))
           ? call(host("desktopRequest"),
                  props("op", str("setDefault"), "uri",
                        get(at(get(current, "remoteItems"), 0), "uri"),
                        "handler", get(current, "value")))
           : call(host("desktopRequest"),
                  props("op", str("setDefault"), "path", get(current, "text"),
                        "handler", get(current, "value"))));
  write("error", field(result, "ok") ? str("") : get(result, "message"));
  if (field(result, "ok")) {
    write("status", str("Default application changed"));
  }
}

Value openTerminalHere(Value index) {
  if (same(index, missing))
    index = firstSelected();
  Value tab = currentTab();
  Value entry =
      ((numberOf(index) >= 0) ? get(get(tab, "entries"), index) : missing);
  Value path = ((!same(entry, missing) && eq(get(entry, "kind"), "dir"))
                    ? entryPath(tab, entry)
                    : get(tab, "cwd"));
  openTerminalAt(path);
  return missing;
}

static void openTerminalAt(Value path) {
  if (!truth(requireFolder(path))) {
    return;
  }
  Value result =
      call(host("desktopRequest"), props("op", str("terminal"), "path", path));
  write("error", field(result, "ok") ? str("") : get(result, "message"));
}

Value duplicateName(Value name, Value number) {
  if (same(number, missing))
    number = num(1);
  Value suffix = (same(number, num(1)) ? str(" copy")
                                       : join(str(" copy "), zx_text(number)));
  Value cut = call(host("lastOf"), name, str("."));
  if (numberOf(cut) <= 0) {
    return join(zx_text(name), zx_text(suffix));
  }
  return join(zx_text(method(name, "slice", num(0), cut)), zx_text(suffix),
              zx_text(method(name, "slice", cut)));
}
