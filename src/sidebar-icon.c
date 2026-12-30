#include <zx.h>
#define eq(value, name) zxv_equal(value, zx(name))
static Value constant(Value value) { return value; }
Value builtinPicture(Value label, int size) {
  Value icon = zx_call(zx_import("ziran/icons/catalog", "iconNamed"),
                       eq(label, "Home") ? "home" : "trash");
  Value id = zx_truth(icon) ? zx_get(icon, "id") : zx(0);
  return zx_call(zx_import("ziran/icons/icon", "Icon"),
                 zx_props("id", zx_bind(constant, id), "size", size, "label",
                          zx_bind(constant, label)));
}
static Value picture(Value name, int size, int symbolic, int sidebar) {
  if (symbolic && eq(name, "folder-bookmarks"))
    name = zx("user-bookmarks");
  Value key = symbolic ? zx_join(name, "-symbolic") : name;
  Value image = zx_call(zx_import("./artwork", "sidebarImage"), key, size);
  Value props = zx_props("aria-hidden", "true");
  if (!zxv_equal(image, zxv_undefined())) {
    zx_set(props, "src", image);
    zx_set(props, "width", size);
    zx_set(props, "height", size);
    // Symbolic artwork is an alpha mask and follows the control's text color.
    if (symbolic)
      zx_set(props, "imageColor", "currentColor");
    return zx_element("img", props, zx_array());
  }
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
