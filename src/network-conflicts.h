static Value written(void) {
  return (flag(host("serverBytes"), "value")
              ? join(str(" · "),
                     zx_text(call(host("formatSize"),
                                  get(host("serverBytes"), "value"))),
                     str(" written"))
              : str(""));
}

Value serverProgress(void) {
  if ((!(flag(host("networkAction"), "value")) ||
       !(length(state("transfers"))))) {
    return str("");
  }
  Value request = get(
      at(state("transfers"), num(numberOf(state("position")) - 1)), "request");
  Value action =
      (truth(state("replayDirection"))
           ? (eq(state("replayDirection"), "undo") ? str("Undo") : str("Redo"))
           : (eq(get(request, "op"), "chmodRemote")
                  ? str("Changing permissions")
                  : (eq(get(request, "op"), "renameRemote")
                         ? str("Renaming")
                         : (eq(get(request, "op"), "openRemote")
                                ? str("Opening")
                                : (eq(get(request, "op"), "deleteRemote")
                                       ? str("Deleting")
                                       : (eq(get(request, "op"), "trashRemote")
                                              ? str("Moving to Trash")
                                              : (truth(method(
                                                     get(request, "op"),
                                                     "startsWith", str("move")))
                                                     ? str("Moving")
                                                     : str("Copying"))))))));
  return join(zx_text((flag(host("serverPaused"), "value") ? str("Paused · ")
                                                           : str(""))),
              zx_text(action), str(" "), zx_text(state("position")),
              str(" of "), zx_text(num(length(state("transfers")))),
              zx_text(written()), str(" · "),
              zx_text(call(host("transferPath"), request)));
}

static Value logTransfer(Value result) {
  if (!(length(state("transfers")))) {
    return missing;
  }
  Value request = get(
      at(state("transfers"), num(numberOf(state("position")) - 1)), "request");
  if ((!eq(get(request, "op"), "openRemote") &&
       !eq(get(request, "op"), "resolveRemote"))) {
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
  if ((!(flag(item, "choice")) ||
       ((((((!eq(get(request, "op"), "copyRemote") &&
             !eq(get(request, "op"), "moveRemote")) &&
            !eq(get(request, "op"), "download")) &&
           !eq(get(request, "op"), "upload")) &&
          !eq(get(request, "op"), "moveToLocal")) &&
         !eq(get(request, "op"), "moveToServer"))))) {
    return yes(0);
  }
  if (eq(get(item, "choice"), "skip")) {
    logTransfer(str("Skipped"));
    return yes(1);
  }

  if (eq(get(item, "choice"), "keep")) {
    if (numberOf((truth(get(item, "attempt")) ? get(item, "attempt")
                                              : num(0))) >= 100) {
      return yes(0);
    }
    set(item, "original",
        (truth(get(item, "original")) ? get(item, "original")
                                      : destinationName(request)));
    set(item, "attempt",
        num(numberOf(
                (truth(get(item, "attempt")) ? get(item, "attempt") : num(0))) +
            1));
    set(request, "name",
        call(host("duplicateName"), get(item, "original"),
             get(item, "attempt")));
    set(request, "merge", missing);
    if (flag(request, "interactive")) {
      set(request, "interactive", missing);
    }
    set(request, "replace", missing);
  } else if (((eq(get(item, "choice"), "replace") && truth(replaceable)) &&
              !(flag(request, "replace")))) {
    set(request, "replace", yes(1));
  } else if (((eq(get(item, "choice"), "merge") && truth(mergeable)) &&
              !(flag(request, "merge")))) {
    set(request, "merge", yes(1));
    set(request, "interactive", yes(1));
  } else {
    return yes(0);
  }

  save("position", num(numberOf(state("position")) - 1));
  return yes(1);
}

static Value askNested(Value conflict) {
  if ((flag(get(host("dialog"), "value"), "kind") &&
       !eq(get(get(host("dialog"), "value"), "kind"), "operations"))) {
    return yes(0);
  }
  Value item = at(state("transfers"), num(numberOf(state("position")) - 1));
  Value uri = get(conflict, "uri");
  Value name =
      call(host("decodeURIComponent"),
           call(host("baseName"), (truth(method(uri, "endsWith", str("/")))
                                       ? method(uri, "slice", num(0), num(-1))
                                       : uri)));
  Value repeated = yes(same(get(item, "lastChild"), uri));
  set(item, "lastChild", uri);
  set(item, "childAttempt",
      (truth(repeated) ? num(numberOf((truth(get(item, "childAttempt"))
                                           ? get(item, "childAttempt")
                                           : num(1))) +
                             1)
                       : num(1)));
  Value suggested =
      call(host("duplicateName"), name, get(item, "childAttempt"));
  Value action = get(item, "nestedChoice");
  if (((truth(action) &&
        ((!eq(action, "replace") || flag(conflict, "replaceable")))) &&
       numberOf(get(item, "childAttempt")) <= 100)) {
    save("answer",
         zx_props("op", str("pollNetwork"), "decision",
                  zx_props("id", get(conflict, "id"), "action", action, "name",
                           (eq(action, "keep") ? suggested : missing))));
    return yes(1);
  }

  Value owner = call(host("makeDialog"), str("serverFailure"));
  set(owner, "nestedConflict", get(conflict, "id"));
  set(owner, "value", name);
  set(owner, "replaceable", get(conflict, "replaceable"));
  set(owner, "note", uri);
  set(owner, "text",
      (truth(repeated)
           ? str("That name is taken. Enter a different name.")
           : str("“All” applies only to conflicts in this folder merge.")));
  set(host("promptValue"), "value", suggested);
  save("nestedPrompt", owner);
  call(host("openDialog"), owner);
  return yes(1);
}

static Value answerNested(Value action, Value all) {
  Value owner = state("nestedPrompt");
  if ((((!(truth(owner)) || !same(get(host("dialog"), "value"), owner)) ||
        !(flag(owner, "nestedConflict"))) ||
       ((eq(action, "replace") && !(flag(owner, "replaceable")))))) {
    return missing;
  }
  Value item = at(state("transfers"), num(numberOf(state("position")) - 1));
  Value name =
      (eq(action, "keep")
           ? (truth(all) ? call(host("duplicateName"), get(owner, "value"),
                                get(item, "childAttempt"))
                         : get(host("promptValue"), "value"))
           : missing);
  if ((!same(name, missing) &&
       ((((((!(truth(name)) || eq(name, ".")) || eq(name, "..")) ||
           numberOf(method(name, "indexOf", str("/"))) >= 0) ||
          same(name, get(owner, "value"))) ||
         length(name) > 8192)))) {
    save(
        "nestedPrompt",
        updated(owner, zx_props("text",
                                str("Enter a different file or folder name"))));
    set(host("dialog"), "value", state("nestedPrompt"));
    return missing;
  }

  if (truth(all)) {
    set(item, "nestedChoice", action);
  }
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
  if ((truth(state("nestedPrompt")) && !eq(choice, "merge"))) {
    return answerNested(choice, all);
  }
  Value job = state("interrupted");
  if (((((!(truth(job)) ||
          !same(get(host("dialog"), "value"), get(job, "owner"))) ||
         !(flag(get(job, "owner"), "value"))) ||
        flag(host("networkAction"), "value")) ||
       flag(host("discovery"), "value"))) {
    return missing;
  }
  Value remaining = get(job, "next");
  Value item = at(get(job, "batch"), num(numberOf(get(job, "next")) - 1));
  set(item, "choice", choice);
  set(item, "attempt", missing);
  set(item, "original", missing);
  save("transfers", get(job, "batch"));
  save("position", get(job, "next"));
  if (truth(applyChoice(
          at(state("transfers"), num(numberOf(state("position")) - 1)),
          yes(!(!(flag(get(job, "owner"), "mergeable")))),
          yes(!(!(flag(get(job, "owner"), "replaceable"))))))) {
    set(job, "next", state("position"));
  } else {
    save("transfers", zx_array());
    return missing;
  }

  if (truth(all)) {
    for (int i = numberOf(remaining); i < length(get(job, "batch")); i++) {
      set(at(get(job, "batch"), num(i)), "choice", choice);
    }
  }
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
  Value op = optional(
      optional(at(state("transfers"), num(numberOf(state("position")) - 1)),
               str("request")),
      str("op"));
  if (truth(state("replayDirection"))) {
    // History never offers to replace, merge or rename an unrelated
    // destination. Leave blocked actions available for an explicit retry after
    // a conflict. An expired version cannot be retried and must not block older
    // history.
    Value pending =
        method(state("transfers"), "slice",
               (truth(expired) ? state("position")
                               : num(numberOf(state("position")) - 1)));
    if (length(pending)) {
      rememberBatch(
          (eq(state("replayDirection"), "undo") ? str("redo") : str("undo")),
          pending);
    }
    set(host("error"), "value", message);
    logTransfer(join(str("Failed · "), zx_text(message)));
    save("transfers", zx_array());
    finishServerHistory();
    return missing;
  }

  if ((eq(op, "renameRemote") || eq(op, "linkRemote"))) {
    exists = yes(0);
  }
  if (((truth(exists) && length(state("transfers"))) &&
       truth(applyChoice(
           at(state("transfers"), num(numberOf(state("position")) - 1)),
           mergeable, replaceable)))) {
    return missing;
  }
  set(host("error"), "value", message);
  logTransfer(join(str("Failed · "), zx_text(message)));
  if (((length(state("transfers")) &&
        ((truth(exists) ||
          numberOf(state("position")) < length(state("transfers"))))) &&
       ((!(flag(get(host("dialog"), "value"), "kind")) ||
         eq(get(get(host("dialog"), "value"), "kind"), "operations"))))) {
    Value owner = call(host("makeDialog"), str("serverFailure"));
    set(owner, "text", message);
    set(owner, "note",
        call(host("transferPath"),
             get(at(state("transfers"), num(numberOf(state("position")) - 1)),
                 "request")));
    set(owner, "index",
        num(length(state("transfers")) - numberOf(state("position"))));
    if (truth(exists)) {
      set(owner, "mergeable", mergeable);
      set(owner, "replaceable", replaceable);
      Value request =
          get(at(state("transfers"), num(numberOf(state("position")) - 1)),
              "request");
      set(at(state("transfers"), num(numberOf(state("position")) - 1)),
          "choice", missing);
      set(owner, "value", destinationName(request));
      set(host("promptValue"), "value",
          call(host("duplicateName"), get(owner, "value")));
    }

    save("interrupted", zx_props("owner", owner, "batch", state("transfers"),
                                 "next", state("position")));
    call(host("openDialog"), owner);
  }

  save("transfers", zx_array());
  if (!(truth(state("interrupted")))) {
    finishServerHistory();
  }
  return missing;
}

Value renameServerTransfer(void) {
  if (truth(state("nestedPrompt"))) {
    return answerNested(str("keep"), yes(0));
  }
  Value job = state("interrupted");
  if (((((!(truth(job)) ||
          !same(get(host("dialog"), "value"), get(job, "owner"))) ||
         !(flag(get(job, "owner"), "value"))) ||
        flag(host("networkAction"), "value")) ||
       flag(host("discovery"), "value"))) {
    return missing;
  }
  Value name = get(host("promptValue"), "value");
  if (((((!(truth(name)) || eq(name, ".")) || eq(name, "..")) ||
        numberOf(method(name, "indexOf", str("/"))) >= 0) ||
       same(name, get(get(job, "owner"), "value")))) {
    set(job, "owner",
        updated(
            get(job, "owner"),
            zx_props("text", str("Enter a different file or folder name"))));
    set(host("dialog"), "value", get(job, "owner"));
    return missing;
  }

  Value item = at(get(job, "batch"), num(numberOf(get(job, "next")) - 1));
  Value request = get(item, "request");
  if ((((((!eq(get(request, "op"), "copyRemote") &&
           !eq(get(request, "op"), "moveRemote")) &&
          !eq(get(request, "op"), "download")) &&
         !eq(get(request, "op"), "moveToLocal")) &&
        !eq(get(request, "op"), "upload")) &&
       !eq(get(request, "op"), "moveToServer"))) {
    return missing;
  }
  set(request, "name", name);
  set(request, "merge", missing);
  if (flag(request, "interactive")) {
    set(request, "interactive", missing);
  }
  if (flag(request, "replace")) {
    set(request, "replace", missing);
  }
  set(job, "next", num(numberOf(get(job, "next")) - 1));
  skipServerFailure();
  return missing;
}

Value skipServerFailure(void) {
  if (truth(state("nestedPrompt"))) {
    return answerNested(str("skip"), yes(0));
  }
  Value job = state("interrupted");
  if ((((!(truth(job)) ||
         !same(get(host("dialog"), "value"), get(job, "owner"))) ||
        flag(host("networkAction"), "value")) ||
       flag(host("discovery"), "value"))) {
    return missing;
  }
  save("interrupted", missing);
  call(host("closeDialog"));
  save("transfers", get(job, "batch"));
  save("position", get(job, "next"));
  nextTransfer();
  return missing;
}
