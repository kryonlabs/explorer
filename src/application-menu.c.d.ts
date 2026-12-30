import type { Element } from "ziran";
import type { MenuItem } from "ziran/mui/menu";
export function ApplicationMenu(props: {
  items: (index: number) => MenuItem[];
  select: (command: string) => boolean;
}): Element;
export function openApplicationMenu(): void;
