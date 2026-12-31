#include <zx.h>
#define gtk(name) zx_import("ziran/gtk3/view.c", name)
#define eq(value, name) zxv_equal(value, zx(name))
static Value constant(Value value) { return value; }
static Value catalog;
Value builtinPicture(Value label, int size) {
  if (!zx_truth(catalog))
    catalog = zx_call(zx_import("ziran/icons/icons.c", "zx_icons_catalog"),
                      zx_import("ziran/icons/assets/ui.webp", "default"));
  Value icon = zx_call(zx_import("ziran/icons/icons.c", "zx_icons_by_name"),
                       catalog, eq(label, "Home") ? "home" : "trash");
  Value id = zx_truth(icon) ? zx_get(icon, "id") : zx(0);
  return zx_call(zx_import("ziran/icons/icons.c", "zx_icons_icon"),
                 zx_props("id", zx_bind(constant, id), "size", size, "label",
                          zx_bind(constant, label)),
                 catalog);
}
static Value picture(Value name, int size, int symbolic, int sidebar) {
  if (symbolic && eq(name, "folder-bookmarks"))
    name = zx("user-bookmarks");
  Value key = symbolic ? zx_join(name, "-symbolic") : name;
  Value image = zx_call(zx_import("./artwork.c", "sidebarImage"), key, size);
  if (!zxv_equal(image, zxv_undefined())) {
    Value widget = zx_call(gtk("gtk_image_new_from_pixbuf"), image);
    zx_call(gtk("gtk_widget_show"), widget);
    zx_call(gtk("gtk_widget_size_allocate"), widget,
            zx_call(gtk("gtk3_rectangle"), 0, 0, size, size));
    Value rendered = zx_call(gtk("gtk3_render_widget"), widget);
    // Keep GTK's painted image in the toolbar's flex layout.
    Value node = zx_get(zx_get(rendered, "children"), 0),
          props = zx_get(node, "props");
    zx_set(props, "aria-hidden", "true");
    zx_set(props, "style", "object-fit:contain;pointer-events:none;");
    zx_set(props, "width", size);
    zx_set(props, "height", size);
    // Symbolic artwork is an alpha mask and follows the control's text color.
    if (symbolic)
      zx_set(props, "imageColor", "currentColor");
    return node;
  }
  Value props = zx_props("aria-hidden", "true");
  int width = size, height = size;
  if (sidebar && !symbolic) {
    if (eq(name, "user-home") || eq(name, "user-trash"))
      return builtinPicture(zx(eq(name, "user-home") ? "Home" : "Trash"), size);
    int drive = eq(name, "drive-harddisk") || eq(name, "computer");
    zx_set(props, "className",
           drive ? "explorer-drive" : "explorer-folder-small");
    width = (size * 9 + 5) / 10;
    height = (size * 3 + 2) / 4;
  }
  zx_set(
      props, "style",
      zx_join("width:", zx_text(width), "px;height:", zx_text(height), "px"));
  return zx_element("span", props, zx_array());
}
Value themePicture(Value name, int size, Value symbolic) {
  return picture(name, size, zx_truth(symbolic), 0);
}
Value sidebarPicture(Value name, int size, Value symbolic) {
  return picture(name, size, zx_truth(symbolic), 1);
}
