import type { Element } from "ziran";
import { Icon } from "ziran/icons/icon";
import { iconNamed } from "ziran/icons/catalog";
import { sidebarImage } from "./artwork";

export function sidebarPicture(name: string, size: number): Element {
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
