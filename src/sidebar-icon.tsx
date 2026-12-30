import type { Element } from "ziran";
import { Icon } from "ziran/icons/icon";
import { iconNamed } from "ziran/icons/catalog";
import { sidebarImage } from "./artwork";

// Symbolic theme artwork is an alpha mask. Tint it with the control text so
// it follows dark mode, active selection, hover and disabled states.
export function themePicture(name: string, size: number, symbolic = false): Element {
  const image = sidebarImage(symbolic ? name + "-symbolic" : name, size);
  if (image === undefined)
    return <span aria-hidden="true" style={"width:" + size + "px;height:" + size + "px"} />;
  return (
    <img
      aria-hidden="true"
      src={image}
      width={size}
      height={size}
      imageColor={symbolic ? "currentColor" : undefined}
    />
  );
}

export function sidebarPicture(name: string, size: number, symbolic: boolean): Element {
  if (symbolic)
    return themePicture(name === "folder-bookmarks" ? "user-bookmarks" : name, size, true);
  const image = sidebarImage(name, size);
  if (image !== undefined)
    return <img src={image} width={size} height={size} aria-hidden="true" />;
  if (name === "user-home" || name === "user-trash") {
    const home = name === "user-home";
    const icon = iconNamed(home ? "home" : "trash");
    const id = icon === undefined ? 0 : icon.id;
    return <Icon id={() => id} size={size} label={() => (home ? "Home" : "Trash")} />;
  }
  const drive = name === "drive-harddisk" || name === "computer";
  return (
    <span
      className={drive ? "explorer-drive" : "explorer-folder-small"}
      style={
        "width:" +
        Math.round(size * 0.9) +
        "px;height:" +
        Math.round(size * 0.75) +
        "px"
      }
      aria-hidden="true"
    />
  );
}
