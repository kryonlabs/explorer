#ifndef markNode
#define markNode(t, p, c) zx_element(t, p, c)
#define surface(t, p) zx_call(zx_import("ziran/ui/surfaces.c", t), p)
#endif
#define gtk(name) zx_import("ziran/gtk3/view.c", name)
static Value bindings;
#define draft get(bindings, "draft")
#define refresh() zx_call(get(bindings, "refresh"))
static Value title(void) { return zx("Highlights and emblems"); }
static Value width(void) { return zx(490); }
static void clearMarks(void) {
  set(draft, "foreground", "");
  set(draft, "background", "");
  set(draft, "keepText", zx_bool(0));
  set(draft, "keepFill", zx_bool(0));
  set(draft, "mixed", 0);
  set(draft, "emblems", 0);
  refresh();
}
static void toggle(Value bit) {
  int mask = zx_number(bit);
  set(draft, "mixed", (int)zx_number(get(draft, "mixed")) & ~mask);
  set(draft, "emblems", bits(draft) ^ mask);
  refresh();
}
static void choose(Value field, Value color) {
  set(draft, eq(field, "foreground") ? "keepText" : "keepFill", zx_bool(0));
  set(draft, field, color);
  refresh();
}
static void swatch(Value data) { choose(get(data, 0), get(data, 1)); }
static Value pressed(Value label, int active) {
  Value button = zx_call(gtk("gtk_toggle_button_new_with_label"), label);
  zx_call(gtk("gtk_toggle_button_set_active"), button, zx_bool(active));
  return zx_call(gtk("gtk_toggle_button_get_active"), button);
}
#define options(children)                                                      \
  markNode("div", zx_props("className", "explorer-mark-options"), children)
#define line(children)                                                         \
  markNode("p", zx_props("className", "explorer-modal-line"), children)
#define button(label, fn)                                                      \
  markNode("button", zx_props("onClick", fn), zx_list(label))
static Value colorRow(int text) {
  Value field = zx(text ? "foreground" : "background"),
        color = get(draft, field),
        label = zx(text ? "Foreground" : "Background"), colors = palette();
  Value choices = zx_list(markNode("input",
                                   zx_props("aria-label", label, "value", color,
                                            "onInput", zx_bind(choose, field)),
                                   zx_array()));
  for (int i = 0; i < zx_length(colors); i++) {
    Value v = get(colors, i), name = zx_join(label, " ", v);
    push(choices,
         markNode("button",
                  zx_props("className", "explorer-swatch", "aria-label", name,
                           "title", v, "aria-pressed",
                           pressed(name, eq(v, color)), "style",
                           zx_join("background:", v, ";"), "onClick",
                           zx_bind(swatch, zx_list(field, v))),
                  zx_array()));
  }
  push(choices, button("Default", zx_bind(swatch, zx_list(field, ""))));
  return markNode(
      "div", zx_object(),
      zx_list(line(zx_list(label, flag(draft, text ? "keepText" : "keepFill")
                                      ? " · Mixed (unchanged)"
                                      : "")),
              options(choices)));
}
Value marksView(Value host) {
  bindings = host;
  int valid = validColors(draft), mixed = zx_number(get(draft, "mixed")),
      mask = bits(draft);
  Value names = labels(), icons = symbols(), buttons = zx_array();
  for (int i = 0; i < 4; i++) {
    int bit = 1 << i;
    Value label = get(names, i);
    push(buttons,
         markNode("button",
                  zx_props("aria-pressed", pressed(label, (mask & bit) != 0),
                           "onClick", zx_bind(toggle, zx(bit))),
                  zx_list(mixed & bit  ? "– "
                          : mask & bit ? "✓ "
                                       : "",
                          get(icons, i), " ", label)));
  }
  Value style =
      valid ? markStyle(get(draft, "foreground"), get(draft, "background"))
            : zx("");
  Value body = zx_list(
      markNode("h2", zx_props("className", "explorer-modal-title"),
               zx_list(title())),
      markNode("p",
               zx_props("className", "explorer-mark-preview", "style", style),
               zx_list(emblemText(zx(mask), zx_bool(0)), " ",
                       get(draft, "caption"))),
      markNode("p", zx_props("className", "explorer-modal-note"),
               zx_list("Choose a color or enter #RRGGBB.")),
      colorRow(1), colorRow(0),
      line(zx_list("Emblems", mixed ? " · – indicates mixed selection" : "")),
      options(buttons),
      markNode(
          "p", zx_props("when", zx_bool(!valid), "role", "alert"),
          zx_list("Enter six hexadecimal digits after # or choose Default.")));
  Value actions = zx_list(button("Clear all", zx(clearMarks)),
                          button("Cancel", get(host, "close")),
                          markNode("button",
                                   zx_props("disabled", zx_bool(!valid),
                                            "onClick", get(host, "apply")),
                                   zx_list("Apply")));
  return surface(
      "ui_dialog",
      zx_props(
          "id", "explorer-marks", "open", get(host, "open"), "label", zx(title),
          "width", zx(width), "onCancel", get(host, "close"), "scrollable",
          zx_bool(1), "children",
          zx_list(surface("ui_dialog_body", zx_props("children", body)),
                  surface("ui_dialog_actions", zx_props("children", actions)))));
}
