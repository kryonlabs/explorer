static int selected(Value path) {
  Value chosen = get("chosen");
  for (int i = 0; i < zx_length(chosen); i++)
    if (eq(G(G(chosen, i), "path"), path))
      return i;
  return -1;
}
static void chooseRow(Value item) {
  int index = selected(G(item, "path"));
  if (index < 0)
    push(get("chosen"), item);
  else
    zx_method(get("chosen"), "splice", index, 1);
  changed();
}
static void selectMatches(void) {
  if (yes(state, "loading") || yes(state, "error") || !yes(state, "pattern"))
    return;
  Value chosen = get("chosen"), used = zx_object(), rows = get("visible");
  int before = zx_length(chosen);
  for (int i = 0; i < zx_length(get("existing")); i++)
    S(used, G(get("existing"), i), zx_bool(1));
  for (int i = 0; i < before; i++)
    S(used, G(G(chosen, i), "path"), zx_bool(1));
  for (int i = 0; i < zx_length(rows); i++) {
    Value item = G(rows, i), path = G(item, "path");
    if (!yes(used, path) && !zx_truth(call("isTrashPath", path)) &&
        zx_truth(call("matchPattern", get("pattern"), G(item, "name")))) {
      push(chosen, item);
      S(used, path, zx_bool(1));
    }
  }
  put("problem", before == zx_length(chosen)
                     ? "No additional items match this pattern"
                     : "");
  changed();
}
static void clearChosen(void) {
  put("chosen", zx_array());
  put("problem", "");
  changed();
}
static Value enter(Value key, Value event) {
  if (!eq(G(event, "key"), "Enter"))
    return zx_bool(0);
  if (eq(key, "location"))
    effect("go", 0);
  else
    selectMatches();
  return zx_bool(1);
}
static Value pickerField(Value key, Value label) {
  return node("input",
              zx_props("autoFocus", zx_bool(eq(key, "location")), "aria-label",
                       label, "value", get(key), "onInput", zx_bind(input, key),
                       "onKeyDown", zx_bind(enter, key)),
              zx_array());
}
Value pickerView(Value bindings) {
  host = bindings;
  Value rows = get("visible"), path = get("path");
  int count = zx_length(get("chosen")), n = zx_length(rows),
      start = zx_number(get("page")) * PAGE;
  Value location = row(zx_list(
      button(zx("Up"), action("browse", call("parentPath", path)),
             disabled(eq(path, "/"))),
      pickerField(zx("location"), zx("Folder")), btn("Go", action("go", 0)),
      toggle(zx("Hidden"), yes(state, "hidden"), action("hidden", 0),
             zx_object())));
  Value pattern = row(zx_list(
      pickerField(zx("pattern"), zx("Name pattern")),
      button(zx("Select matches"), zx(selectMatches),
             disabled(yes(state, "loading") || yes(state, "error") ||
                      !yes(state, "pattern"))),
      button(zx("Clear selection"), zx(clearChosen), disabled(!count))));
  Value body = zx_list(heading(), location, pattern);
  for (int i = start; i < n && i < start + PAGE; i++) {
    Value item = G(rows, i), source = G(item, "path"), name = G(item, "name");
    int included = has(get("existing"), source),
        checked = included || selected(source) >= 0;
    Value props = zx_props(
        "disabled", zx_bool(included || zx_truth(call("isTrashPath", source))),
        "aria-label", zx_join("Select ", name));
    Value children =
        zx_list(toggle(zx(checked ? "✓" : "○"), checked,
                       zx_bind(chooseRow, item), props),
                node("p", zx_props("title", source), zx_list(name)),
                button(zx("Open"), action("browse", source),
                       zx_props("when", zx_bool(eq(G(item, "kind"), "dir") &&
                                                !yes(item, "link")))));
    push(body,
         node("div", zx_props("className", "explorer-batch-row", "key", source),
              children));
  }
  if (yes(state, "problem") || (!yes(state, "loading") && start >= n))
    push(body,
         node("p", zx_object(),
              zx_list(yes(state, "problem") ? get("problem")
                                            : zx("This folder is empty."))));
  pages(body, n, PAGE);
  return dialog(
      body, zx_list(btn("Cancel", action("close", 0)),
                    button(zx_join("Add selected (", zx_text(zx(count)), ")"),
                           action("accept", get("chosen")), disabled(!count))));
}
