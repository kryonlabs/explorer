// Promote only the ancestors of opened matches to navigation history.
static Value resultParent(Value item, Value root) {
  Value results =
      optional(get(call(host("currentTab")), "search"), str("remote"));
  if ((!(truth(results)) ||
       !(truth(at(get(results, "parents"), get(item, "uri")))))) {
    return root;
  }
  Value ancestor = at(get(results, "parents"), get(item, "uri"));
  while ((!same(ancestor, root) && truth(at(get(results, "parents"), ancestor)))) {
    setAt(host("mountedParents"), ancestor, at(get(results, "parents"), ancestor));
    setAt(host("networkNames"), ancestor, at(get(results, "names"), ancestor));
    ancestor = at(get(results, "parents"), ancestor);
  }

  return at(get(results, "parents"), get(item, "uri"));
}

Value stopRemoteSearch(void) {
  Value search = get(call(host("currentTab")), "search");
  if (!(truth(optional(search, str("remote"))))) {
    return missing;
  }
  if (same(state("runningSearch"), get(search, "remote"))) {
    stopDiscovery();
  }
  set(search, "head", num(length(get(search, "pending"))));
  set(get(search, "remote"), "message",
      str("Search stopped. Results may be incomplete."));
  return missing;
}

static Value searchMounted(Value tab, Value results) {
  Value search = get(tab, "search");
  if (!(truth(search))) {
    return yes(0);
  }
  if (!same(get(results, "revision"), get(host("networkRevision"), "value"))) {
    call(host("runSearch"), get(tab, "searchQuery"), get(tab, "recursive"));
    return yes(1);
  }

  if (numberOf(get(search, "head")) >= length(get(search, "pending"))) {
    return yes(0);
  }
  Value folder = at(get(search, "pending"), get(search, "head"));
  Value reply =
      (flag(host("discovery"), "value")
           ? call(host("desktopNetwork"), zx_props("op", str("pollNetwork")))
           : call(host("desktopNetwork"),
                  zx_props("op", str("browseMounted"), "uri", folder,
                           "pageSize", state("pageSize"))));
  if ((flag(reply, "ok") && flag(reply, "pending"))) {
    Value started = yes(!(flag(host("discovery"), "value")));
    save("runningSearch", results);
    set(host("discovery"), "value", folder);
    if (!(truth(optional(get(reply, "locations"), str("length"))))) {
      return started;
    }
  } else {
    save("runningSearch", missing);
    set(host("discovery"), "value", str(""));
    set(search, "head", num(numberOf(get(search, "head")) + 1));
  }

  if (!(flag(reply, "ok"))) {
    set(search, "skipped", num(numberOf(get(search, "skipped")) + 1));
    set(results, "message",
        join(zx_text(get(search, "skipped")), str(" folders skipped. "),
             zx_text(get(reply, "message"))));
    return yes(1);
  }

  {
    Value sequence = get(reply, "locations");
    for (int i = 0; i < length(sequence); i++) {
      Value item = at(sequence, num(i));
      {
        if (((((!(flag(tab, "showHidden")) &&
                truth(call(host("isHidden"), get(item, "name"),
                           yes(!(!(flag(item, "file")))))))) ||
              same(get(item, "uri"), get(tab, "cwd"))) ||
             truth(at(get(results, "parents"), get(item, "uri"))))) {
          continue;
        }
        Value recurse = yes(((flag(tab, "recursive") && flag(item, "browse")) &&
                             !(flag(item, "file"))));
        Value match =
            call(host("searchMatches"), get(search, "query"), get(item, "name"),
                 get(search, "accents"), get(search, "sensitive"));
        if ((!(truth(match)) && !(truth(recurse)))) {
          continue;
        }
        setAt(get(results, "parents"), get(item, "uri"), folder);
        if (truth(recurse)) {
          setAt(get(results, "names"), get(item, "uri"), get(item, "name"));
          method(get(search, "pending"), "push", get(item, "uri"));
        }

        if (truth(match)) {
          method(get(results, "locations"), "push", item);
        }
      }
    }
  }
  return yes(1);
}

Value stopDiscovery(void) {
  save("answer", missing);
  save("nestedPrompt", missing);
  if (flag(host("networkAction"), "value")) {
    if (truth(state("stoppingMove"))) {
      return missing;
    }
    if (!(truth(state("betweenItems")))) {
      logTransfer(str("Cancellation requested"));
      if ((truth(state("currentRequest")) &&
           truth(call(host("hasMoveHistory"), state("currentRequest"))))) {
        // A stopped move may have already published files. Drain the worker's
        // final receipt before refreshing the folders or starting another job.
        Value reply = (truth(state("completedImmediately"))
                           ? state("completedImmediately")
                           : call(host("desktopNetwork"),
                                  zx_props("op", str("cancelNetwork"))));
        save("completedImmediately",
             ((flag(reply, "ok") && flag(reply, "pending")) ? missing : reply));
        save("stoppingMove", yes(1));
        resetPause();
        return missing;
      }

      call(host("desktopNetwork"), zx_props("op", str("cancelNetwork")));
    } else {
      call(host("recordOperation"),
           str("Cancelled remaining server transfers"));
    }
    resetPause();
    set(host("networkAction"), "value", str(""));
    save("transfers", zx_array());
    finishServerHistory();
    if (truth(state("changesServer"))) {
      set(host("networkRevision"), "value",
          num(numberOf(get(host("networkRevision"), "value")) + 1));
    }
    if (truth(state("changesLocal"))) {
      call(host("localFilesChanged"));
    }
    return missing;
  }

  if ((!(flag(host("discovery"), "value")) || truth(state("cancelling")))) {
    return missing;
  }
  save("runningSearch", missing);
  save("pages", zx_array());
  Value reply =
      call(host("desktopNetwork"), zx_props("op", str("cancelNetwork")));
  save("cancelling", yes((flag(reply, "ok") && flag(reply, "pending"))));
  if (!(truth(state("cancelling")))) {
    set(host("discovery"), "value", str(""));
  }
  return missing;
}
