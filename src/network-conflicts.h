static Value written(void) {
  return (enabled("serverBytes")
              ? join(str(" · "),
                     zx_text(call(host("formatSize"), read("serverBytes"))),
                     str(" written"))
              : str(""));
}

Value serverProgress(void) {
  if (!enabled("networkAction") || !length(state("transfers")))
    return str("");
  Value request = get(activeTransfer(), "request");
  Value op = get(request, "op"), action = str("Copying");
  if (truth(state("replayDirection")))
    action = eq(state("replayDirection"), "undo") ? str("Undo") : str("Redo");
  else if (eq(op, "chmodRemote"))
    action = str("Changing permissions");
  else if (eq(op, "renameRemote"))
    action = str("Renaming");
  else if (eq(op, "openRemote"))
    action = str("Opening");
  else if (eq(op, "deleteRemote"))
    action = str("Deleting");
  else if (eq(op, "trashRemote"))
    action = str("Moving to Trash");
  else if (truth(method(op, "startsWith", str("move"))))
    action = str("Moving");
  return join(zx_text(enabled("serverPaused") ? str("Paused · ") : str("")),
              zx_text(action), str(" "), zx_text(state("position")),
              str(" of "), zx_text(num(length(state("transfers")))),
              zx_text(written()), str(" · "),
              zx_text(call(host("transferPath"), request)));
}

static Value logTransfer(Value result) {
  if (!length(state("transfers")))
    return missing;
  Value request = get(activeTransfer(), "request");
  if (!eq(get(request, "op"), "openRemote") &&
      !eq(get(request, "op"), "resolveRemote")) {
    call(host("recordOperation"),
         join(zx_text(result), zx_text(written()), str(" · "),
              zx_text(call(host("transferPath"), request))));
  }
  return missing;
}

static Value destinationName(Value request) {
  Value source = call(host("transferPath"), request);
  Value path = (truth(method(source, "endsWith", str("/")))
                    ? method(source, "slice", num(0), num(-1))
                    : source);
  Value name = call(host("baseName"), path);
  return (truth(get(request, "name"))
              ? get(request, "name")
              : (truth(method(path, "startsWith", str("/")))
                     ? name
                     : call(host("decodeURIComponent"), name)));
}

static Value applyChoice(Value item, Value mergeable, Value replaceable) {
  Value request = get(item, "request");
  if (!flag(item, "choice") || (((((!eq(get(request, "op"), "copyRemote") &&
                                    !eq(get(request, "op"), "moveRemote")) &&
                                   !eq(get(request, "op"), "download")) &&
                                  !eq(get(request, "op"), "upload")) &&
                                 !eq(get(request, "op"), "moveToLocal")) &&
                                !eq(get(request, "op"), "moveToServer"))) {
    return yes(0);
  }
  if (eq(get(item, "choice"), "skip")) {
    logTransfer(str("Skipped"));
    return yes(1);
  }

  if (eq(get(item, "choice"), "keep")) {
    if (numberOf(truth(get(item, "attempt")) ? get(item, "attempt") : num(0)) >=
        100) {
      return yes(0);
    }
    set(item, "original",
        truth(get(item, "original")) ? get(item, "original")
                                     : destinationName(request));
    set(item, "attempt",
        num(numberOf(truth(get(item, "attempt")) ? get(item, "attempt")
                                                 : num(0)) +
            1));
    set(request, "name",
        call(host("duplicateName"), get(item, "original"),
             get(item, "attempt")));
    set(request, "merge", missing);
    if (flag(request, "interactive"))
      set(request, "interactive", missing);
    set(request, "replace", missing);
  } else if ((eq(get(item, "choice"), "replace") && truth(replaceable)) &&
             !flag(request, "replace")) {
    set(request, "replace", yes(1));
  } else if ((eq(get(item, "choice"), "merge") && truth(mergeable)) &&
             !flag(request, "merge")) {
    set(request, "merge", yes(1));
    set(request, "interactive", yes(1));
  } else {
    return yes(0);
  }

  save("position", num(numberOf(state("position")) - 1));
  return yes(1);
}

static Value askNested(Value conflict) {
  if (flag(read("dialog"), "kind") &&
      !eq(get(read("dialog"), "kind"), "operations")) {
    return yes(0);
  }
  Value item = activeTransfer();
  Value uri = get(conflict, "uri");
  Value name =
      call(host("decodeURIComponent"),
           call(host("baseName"), truth(method(uri, "endsWith", str("/")))
                                      ? method(uri, "slice", num(0), num(-1))
                                      : uri));
  Value repeated = yes(same(get(item, "lastChild"), uri));
  set(item, "lastChild", uri);
  set(item, "childAttempt",
      truth(repeated) ? num(numberOf(truth(get(item, "childAttempt"))
                                         ? get(item, "childAttempt")
                                         : num(1)) +
                            1)
                      : num(1));
  Value suggested =
      call(host("duplicateName"), name, get(item, "childAttempt"));
  Value action = get(item, "nestedChoice");
  if ((truth(action) &&
       (!eq(action, "replace") || flag(conflict, "replaceable"))) &&
      numberOf(get(item, "childAttempt")) <= 100) {
    save("answer",
         zx_props("op", str("pollNetwork"), "decision",
                  zx_props("id", get(conflict, "id"), "action", action, "name",
                           eq(action, "keep") ? suggested : missing)));
    return yes(1);
  }

  Value owner = call(host("makeDialog"), str("serverFailure"));
  set(owner, "nestedConflict", get(conflict, "id"));
  set(owner, "value", name);
  set(owner, "replaceable", get(conflict, "replaceable"));
  set(owner, "note", uri);
  set(owner, "text",
      truth(repeated)
          ? str("That name is taken. Enter a different name.")
          : str("“All” applies only to conflicts in this folder merge."));
  write("promptValue", suggested);
  save("nestedPrompt", owner);
  call(host("openDialog"), owner);
  return yes(1);
}

static Value answerNested(Value action, Value all) {
  Value owner = state("nestedPrompt");
  if (((!truth(owner) || !same(read("dialog"), owner)) ||
       !flag(owner, "nestedConflict")) ||
      (eq(action, "replace") && !flag(owner, "replaceable"))) {
    return missing;
  }
  Value item = activeTransfer();
  Value name =
      (eq(action, "keep")
           ? (truth(all) ? call(host("duplicateName"), get(owner, "value"),
                                get(item, "childAttempt"))
                         : read("promptValue"))
           : missing);
  if (!same(name, missing) &&
      (((((!truth(name) || eq(name, ".")) || eq(name, "..")) ||
         numberOf(method(name, "indexOf", str("/"))) >= 0) ||
        same(name, get(owner, "value"))) ||
       length(name) > 8192)) {
    save(
        "nestedPrompt",
        updated(owner, zx_props("text",
                                str("Enter a different file or folder name"))));
    write("dialog", state("nestedPrompt"));
    return missing;
  }

  if (truth(all))
    set(item, "nestedChoice", action);
  save("answer", zx_props("op", str("pollNetwork"), "decision",
                          zx_props("id", get(owner, "nestedConflict"), "action",
                                   action, "name", name)));
  save("nestedPrompt", missing);
  call(host("closeDialog"));
  return missing;
}

Value repeatServerChoice(Value choice, Value all) {
  if (same(all, missing))
    all = yes(1);
  if (truth(state("nestedPrompt")) && !eq(choice, "merge"))
    return answerNested(choice, all);
  Value job = state("interrupted");
  if ((((!truth(job) || !same(read("dialog"), get(job, "owner"))) ||
        !flag(get(job, "owner"), "value")) ||
       enabled("networkAction")) ||
      enabled("discovery")) {
    return missing;
  }
  Value remaining = get(job, "next");
  Value item = at(get(job, "batch"), num(numberOf(get(job, "next")) - 1));
  set(item, "choice", choice);
  set(item, "attempt", missing);
  set(item, "original", missing);
  save("transfers", get(job, "batch"));
  save("position", get(job, "next"));
  if (truth(applyChoice(activeTransfer(),
                        yes(!(!flag(get(job, "owner"), "mergeable"))),
                        yes(!(!flag(get(job, "owner"), "replaceable")))))) {
    set(job, "next", state("position"));
  } else {
    save("transfers", zx_array());
    return missing;
  }

  if (truth(all))
    for (int i = numberOf(remaining); i < length(get(job, "batch")); i++)
      set(at(get(job, "batch"), num(i)), "choice", choice);
  skipServerFailure();
  return missing;
}

static Value transferFailed(Value message, Value exists, Value mergeable,
                            Value replaceable, Value expired) {
  if (same(mergeable, missing))
    mergeable = yes(0);
  if (same(replaceable, missing))
    replaceable = yes(0);
  if (same(expired, missing))
    expired = yes(0);
  // A failed rename never offers copy, merge or replacement actions.
  Value op = optional(optional(activeTransfer(), str("request")), str("op"));
  if (truth(state("replayDirection"))) {
    // History never offers to replace, merge or rename an unrelated
    // destination. Leave blocked actions available for an explicit retry after
    // a conflict. An expired version cannot be retried and must not block older
    // history.
    Value pending =
        method(state("transfers"), "slice",
               truth(expired) ? state("position")
                              : num(numberOf(state("position")) - 1));
    if (length(pending)) {
      rememberBatch(eq(state("replayDirection"), "undo") ? str("redo")
                                                         : str("undo"),
                    pending);
    }
    write("error", message);
    logTransfer(join(str("Failed · "), zx_text(message)));
    save("transfers", zx_array());
    finishServerHistory();
    return missing;
  }

  if (eq(op, "renameRemote") || eq(op, "linkRemote"))
    exists = yes(0);
  if ((truth(exists) && length(state("transfers"))) &&
      truth(applyChoice(activeTransfer(), mergeable, replaceable))) {
    return missing;
  }
  write("error", message);
  logTransfer(join(str("Failed · "), zx_text(message)));
  if ((length(state("transfers")) &&
       (truth(exists) ||
        numberOf(state("position")) < length(state("transfers")))) &&
      (!flag(read("dialog"), "kind") ||
       eq(get(read("dialog"), "kind"), "operations"))) {
    Value owner = call(host("makeDialog"), str("serverFailure"));
    set(owner, "text", message);
    set(owner, "note",
        call(host("transferPath"), get(activeTransfer(), "request")));
    set(owner, "index",
        num(length(state("transfers")) - numberOf(state("position"))));
    if (truth(exists)) {
      set(owner, "mergeable", mergeable);
      set(owner, "replaceable", replaceable);
      Value request = get(activeTransfer(), "request");
      set(activeTransfer(), "choice", missing);
      set(owner, "value", destinationName(request));
      write("promptValue", call(host("duplicateName"), get(owner, "value")));
    }

    save("interrupted", zx_props("owner", owner, "batch", state("transfers"),
                                 "next", state("position")));
    call(host("openDialog"), owner);
  }

  save("transfers", zx_array());
  if (!truth(state("interrupted")))
    finishServerHistory();
  return missing;
}

Value renameServerTransfer(void) {
  if (truth(state("nestedPrompt")))
    return answerNested(str("keep"), yes(0));
  Value job = state("interrupted");
  if ((((!truth(job) || !same(read("dialog"), get(job, "owner"))) ||
        !flag(get(job, "owner"), "value")) ||
       enabled("networkAction")) ||
      enabled("discovery")) {
    return missing;
  }
  Value name = read("promptValue");
  if ((((!truth(name) || eq(name, ".")) || eq(name, "..")) ||
       numberOf(method(name, "indexOf", str("/"))) >= 0) ||
      same(name, get(get(job, "owner"), "value"))) {
    set(job, "owner",
        updated(
            get(job, "owner"),
            zx_props("text", str("Enter a different file or folder name"))));
    write("dialog", get(job, "owner"));
    return missing;
  }

  Value item = at(get(job, "batch"), num(numberOf(get(job, "next")) - 1));
  Value request = get(item, "request");
  if (((((!eq(get(request, "op"), "copyRemote") &&
          !eq(get(request, "op"), "moveRemote")) &&
         !eq(get(request, "op"), "download")) &&
        !eq(get(request, "op"), "moveToLocal")) &&
       !eq(get(request, "op"), "upload")) &&
      !eq(get(request, "op"), "moveToServer")) {
    return missing;
  }
  set(request, "name", name);
  set(request, "merge", missing);
  if (flag(request, "interactive"))
    set(request, "interactive", missing);
  if (flag(request, "replace"))
    set(request, "replace", missing);
  set(job, "next", num(numberOf(get(job, "next")) - 1));
  skipServerFailure();
  return missing;
}

Value skipServerFailure(void) {
  if (truth(state("nestedPrompt")))
    return answerNested(str("skip"), yes(0));
  Value job = state("interrupted");
  if (((!truth(job) || !same(read("dialog"), get(job, "owner"))) ||
       enabled("networkAction")) ||
      enabled("discovery")) {
    return missing;
  }
  save("interrupted", missing);
  call(host("closeDialog"));
  save("transfers", get(job, "batch"));
  save("position", get(job, "next"));
  nextTransfer();
  return missing;
}
