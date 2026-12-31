void reload(void) {
  if (truth(isNetwork(get(currentTab(), "cwd")))) {
    write("networkRevision", num(numberOf(read("networkRevision")) + 1));
  }
  Value next = refreshTab(currentTab());
  commit(next, listingMessage(next), str(""));
}

// Navigation -----------------------------------------------------------------
Value resolvePath(Value base, Value input) {
  return call(host("resolveLocation"), base, input, host("homeDirectory"),
              host("networkNames"));
}

static Value childOf(Value cwd, Value child) {
  if (!truth(child) || same(child, cwd)) {
    return yes(0);
  }
  if (truth(get(host("mountedParents"), cwd))) {
    return yes(same(get(host("mountedParents"), child), cwd));
  }
  return yes(truth(method(child, "startsWith", str("/"))) &&
             same(call(host("parentPath"), child), cwd));
}

static Value movedTab(Value tab, Value cwd, Value back, Value forward) {
  Value moved =
      withFields(tab, props("cwd", cwd, "back", back, "forward", forward,
                            "entries", array(), "selected", array(), "focus",
                            num(0), "anchor", num(-1)));
  Value next = refreshTab(moved);
  if (!eq(state("refreshFailure"), "")) {
    return tab;
  }
  // Like Thunar, prefer the next history entry when both neighbours are
  // immediate children. Wait for the restored view and all pages to arrive.
  Value after = get(forward, num(length(forward) - 1));
  Value before = get(back, num(length(back) - 1));
  if (truth(childOf(cwd, after))) {
    set(next, "returnFolder", after);
  } else if (truth(childOf(cwd, before))) {
    set(next, "returnFolder", before);
  }
  return next;
}

void navigate(Value path, Value track) {
  Value tab = currentTab();
  Value target = resolvePath(get(tab, "cwd"), path);
  Value cwd = get(tab, "cwd"), forward = get(tab, "forward");
  // Opening the immediate forward destination consumes one step. A different
  // destination starts a branch. Re-entering the current folder does neither.
  int changed = !same(cwd, target);
  if (truth(track) && changed && length(forward) &&
      same(target, at(forward, length(forward) - 1))) {
    goForward();
    return;
  }
  Value history = call(host("visitHistory"), cwd, get(tab, "back"), forward,
                       yes(truth(track) && changed), host("HISTORY_LIMIT"));
  Value next =
      movedTab(tab, target, get(history, "back"), get(history, "forward"));
  commit(next, listingMessage(next), str(""));
}

void navigateTracked(Value path) { navigate(path, yes(1)); }

void jumpHistory(Value previous, Value distance) {
  Value tab = currentTab();
  Value step = call(host("historyStep"), get(tab, "cwd"), get(tab, "back"),
                    get(tab, "forward"), previous, distance);
  if (!truth(step)) {
    return;
  }
  Value next =
      movedTab(tab, get(step, "cwd"), get(step, "back"), get(step, "forward"));
  commit(next, listingMessage(next), str(""));
}

void goBack(void) { jumpHistory(yes(1), num(1)); }

void goForward(void) { jumpHistory(yes(0), num(1)); }

void goUp(void) {
  if (truth(isNetwork(get(currentTab(), "cwd"))) &&
      !same(get(currentTab(), "cwd"), host("NETWORK"))) {
    navigateTracked(truth(get(host("mountedParents"), get(currentTab(), "cwd")))
                        ? get(host("mountedParents"), get(currentTab(), "cwd"))
                        : host("NETWORK"));
    return;
  }
  navigateTracked(truth(virtualName(get(currentTab(), "cwd")))
                      ? host("homeDirectory")
                      : call(host("parentPath"), get(currentTab(), "cwd")));
}

void goHome(void) { navigateTracked(host("homeDirectory")); }

void rememberClosed(Value tab) {
  // Save navigation state without retaining a watch, search cursor or listing.
  Value saved = makeTab(get(tab, "cwd"));
  set(saved, "back", get(tab, "back"));
  set(saved, "forward", get(tab, "forward"));
  set(saved, "showHidden", get(tab, "showHidden"));
  set(saved, "sortMode", get(tab, "sortMode"));
  set(saved, "sortReverse", get(tab, "sortReverse"));
  set(saved, "viewMode", get(tab, "viewMode"));
  set(saved, "zoom", get(tab, "zoom"));
  set(saved, "zoomLevels", get(tab, "zoomLevels"));
  set(saved, "recursive", get(tab, "recursive"));
  set(saved, "searchQuery",
      field(tab, "searching") ? get(tab, "searchQuery") : str(""));
  Value recent = listOf(saved);
  for (int i = 0; (i < numberOf(num(fmin(19, length(read("closedTabs"))))));
       i++) {
    push(recent, at(read("closedTabs"), i));
  }
  write("closedTabs", recent);
}

Value canReopen(void) { return yes(length(read("closedTabs")) > 0); }

void reopenTab(void) {
  Value recent = read("closedTabs");
  if (!length(recent)) {
    return;
  }
  Value remaining = array();
  for (int i = 1; (i < length(recent)); i++) {
    push(remaining, at(recent, i));
  }
  write("closedTabs", remaining);
  Value saved = at(recent, 0);
  Value query = get(saved, "searchQuery");
  Value count = num(length(read("tabs")));
  appendTab(refreshTab(saved), missing);
  if ((length(read("tabs")) > numberOf(count)) && !eq(query, "")) {
    runSearch(query, get(saved, "recursive"));
  }
}

void closeOtherTabs(void) {
  Value keep = currentTab();
  Value list = read("tabs");
  for (int i = 0; (i < length(list)); i++) {
    if (!same(num(i), read("active"))) {
      rememberClosed(at(list, i));
      disposeTab(at(list, i));
    }
  }
  write("active", num(0));
  write("tabs", listOf(keep));
  write("status", listingMessage(keep));
}

void moveTab(Value delta) {
  Value from = read("active");
  Value to = num(numberOf(from) + numberOf(delta));
  if ((numberOf(to) < 0) || (numberOf(to) >= length(read("tabs")))) {
    return;
  }
  Value list = method(read("tabs"), "slice");
  Value step = ((numberOf(to) < numberOf(from)) ? num(-1) : num(1));
  for (int i = numberOf(from); !same(num(i), to); i += (int)numberOf(step)) {
    set(list, num(i), get(list, num(i + numberOf(step))));
  }
  set(list, to, currentTab());
  write("tabs", list);
  write("active", to);
}

void openFolderTab(Value path) { newTab(path, read("focusOpenedTabs")); }

Value prepareFolderTab(Value path) {
  Value source = currentTab();
  Value fresh = makeTab(same(path, missing) ? get(source, "cwd") : path);
  set(fresh, "showHidden", get(source, "showHidden"));
  set(fresh, "sortMode", get(source, "sortMode"));
  set(fresh, "sortReverse", get(source, "sortReverse"));
  set(fresh, "viewMode", get(source, "viewMode"));
  set(fresh, "zoom", get(source, "zoom"));
  set(fresh, "zoomLevels", get(source, "zoomLevels"));
  Value opened = refreshTab(fresh);
  if (!truth(state("refreshFailure"))) {
    return opened;
  }
  write("error", state("refreshFailure"));
  save("refreshFailure", str(""));
  return missing;
}

static void insertTab(Value fresh, int index, Value foreground) {
  Value list = method(read("tabs"), "slice");
  for (int i = length(list); i > index; i--)
    set(list, num(i), at(list, i - 1));
  set(list, num(index), fresh);
  write("tabs", list);
  if (truth(foreground)) {
    write("active", num(index));
    write("status", listingMessage(fresh));
  }
  write("error", str(""));
}

void newTab(Value path, Value foreground) {
  if (same(foreground, missing))
    foreground = yes(1);
  Value fresh = prepareFolderTab(path);
  if (!truth(fresh))
    return;
  if (!same(path, missing)) {
    appendTab(fresh, foreground);
    return;
  }
  // Ctrl+T duplicates navigation, never the live directory watch or search.
  Value source = currentTab();
  set(fresh, "back", method(get(source, "back"), "slice"));
  set(fresh, "forward", method(get(source, "forward"), "slice"));
  insertTab(fresh, (int)numberOf(read("active")) + 1, foreground);
}

static void appendTab(Value fresh, Value foreground) {
  if (same(foreground, missing))
    foreground = yes(1);
  if (!eq(state("refreshFailure"), "")) {
    write("error", state("refreshFailure"));
    save("refreshFailure", str(""));
    return;
  }
  insertTab(fresh, length(read("tabs")), foreground);
}

static Value remainingTabs(Value rows, Value index) {
  Value out = array();
  for (int row = 0; row < length(rows); row++) {
    Value i = num(row);
    if (!same(i, index))
      push(out, at(rows, row));
  }
  return out;
}
void closeTab(Value index) {
  if (same(index, missing))
    index = read("active");
  Value closing = get(read("tabs"), index);
  if (!truth(closing)) {
    return;
  }
  if (same(num(length(read("tabs"))), num(1))) {
    quitWindow();
    return;
  }
  rememberClosed(closing);
  disposeTab(closing);
  Value selected = read("active");
  Value list = remainingTabs(read("tabs"), index);
  write("active", (numberOf(selected) > numberOf(index))
                      ? num(numberOf(selected) - 1)
                      : num(fmin(numberOf(selected), length(list) - 1)));
  write("tabs", list);
  if (same(selected, index)) {
    write("status", listingMessage(currentTab()));
  }
}

void switchTab(Value delta) {
  Value count = num(length(read("tabs")));
  write("active", num((int)((numberOf(read("active")) + numberOf(delta)) +
                            numberOf(count)) %
                      (int)numberOf(count)));
  write("status", listingMessage(currentTab()));
}

void selectTab(Value index) {
  if ((numberOf(index) >= 0) && (numberOf(index) < length(read("tabs")))) {
    write("active", index);
    write("status", listingMessage(currentTab()));
  }
}
