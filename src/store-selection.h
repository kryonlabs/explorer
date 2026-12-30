// Selection and focus
// ----------------------------------------------------------
static Value selectionTab(Value tab, Value selected, Value focusRow,
                          Value anchor) {
  Value next = withFields(
      tab, props("selected", selected, "focus", focusRow, "anchor", anchor));
  set(next, "returnFolder", missing);
  return next;
}

void selectRemote(Value remote) {
  commit(copyFields(copyFields(object(), currentTab()),
                    props("remote", remote, "returnFolder", missing)),
         str(""), str(""));
}

static void updateSelection(Value mode, Value index, Value ctrl, Value shift) {
  if (same(index, missing))
    index = num(-1);
  if (same(ctrl, missing))
    ctrl = yes(0);
  if (same(shift, missing))
    shift = yes(0);
  Value tab = currentTab();
  Value result = call(host("localSelection"), tab, mode, index, ctrl, shift);
  Value next = selectionTab(tab, get(result, "selected"), get(result, "focus"),
                            get(result, "anchor"));
  commit(next, listingMessage(next), str(""));
}

void selectAll(void) { updateSelection(str("all"), missing, missing, missing); }

void invertSelection(void) {
  updateSelection(str("invert"), missing, missing, missing);
}

void clearSelection(void) {
  updateSelection(str("none"), missing, missing, missing);
}

void selectPattern(Value pattern, Value accents, Value sensitive) {
  if (same(accents, missing))
    accents = yes(0);
  if (same(sensitive, missing))
    sensitive = yes(0);
  Value tab = currentTab();
  Value selected = array();
  for (int i = 0; (i < length(get(tab, "selected"))); i++) {
    push(selected, yes(0));
  }
  Value count = num(0);
  for (int i = 0; (i < length(get(tab, "entries"))); i++) {
    if (truth(call(host("matchSelectionPattern"), pattern,
                   get(at(get(tab, "entries"), i), "name"), accents,
                   sensitive))) {
      set(selected, num(i), yes(1));
      count = num(numberOf(count) + 1);
    }
  }
  // Keep keyboard commands on the pattern matches, even if the old focus was
  // elsewhere.
  Value focus = ((truth(count) && !truth(get(selected, get(tab, "focus"))))
                     ? method(selected, "indexOf", yes(1))
                     : get(tab, "focus"));
  Value next = selectionTab(tab, selected, focus, focus);
  commit(next,
         join(str("Select "), zx_text(pattern), str(": "), zx_text(count),
              str(" items")),
         str(""));
}

void clickRow(Value index, Value ctrl, Value shift) {
  Value tab = currentTab();
  if ((numberOf(index) < 0) ||
      (numberOf(index) >= length(get(tab, "entries")))) {
    return;
  }
  updateSelection(str("row"), index, ctrl, shift);
}

void moveFocus(Value delta, Value extend, Value ctrl) {
  Value tab = currentTab();
  if (same(num(length(get(tab, "entries"))), num(0))) {
    return;
  }
  Value target = num(fmax(
      0, numberOf(num(fmin(length(get(tab, "entries")) - 1,
                           numberOf(get(tab, "focus")) + numberOf(delta))))));
  updateSelection(truth(ctrl) ? str("focus") : str("row"), target, ctrl,
                  extend);
}

void spaceToggle(void) { clickRow(get(currentTab(), "focus"), yes(1), yes(0)); }

Value firstSelected(void) {
  Value tab = currentTab();
  for (int i = 0; (i < length(get(tab, "selected"))); i++) {
    if (truth(at(get(tab, "selected"), i))) {
      return num(i);
    }
  }
  return num(-1);
}

Value selectedNames(void) {
  Value tab = currentTab();
  Value names = array();
  for (int i = 0; (i < length(get(tab, "entries"))); i++) {
    if (truth(at(get(tab, "selected"), i))) {
      push(names, get(at(get(tab, "entries"), i), "name"));
    }
  }
  return names;
}

/* With no active selection the reference acts on the focused row. */
Value targetIndex(void) {
  Value index = firstSelected();
  if (numberOf(index) >= 0) {
    return index;
  }
  Value tab = currentTab();
  return (((numberOf(get(tab, "focus")) >= 0) &&
           (numberOf(get(tab, "focus")) < length(get(tab, "entries"))))
              ? get(tab, "focus")
              : num(-1));
}

Value selectedEntry(void) {
  Value index = targetIndex();
  return ((numberOf(index) < 0) ? missing
                                : get(get(currentTab(), "entries"), index));
}

Value entryPath(Value tab, Value entry) {
  return (same(get(entry, "path"), missing)
              ? call(host("joinPath"), get(tab, "cwd"), get(entry, "name"))
              : get(entry, "path"));
}
