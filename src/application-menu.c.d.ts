import type { Element } from "ziran";
import type { MenuItem } from "ziran/mui/menu";
export function ApplicationMenu(props: {
  fileWidth: () => number;
  items: (index: number) => MenuItem[];
  select: (index: number, id: string) => void;
}): Element;
export function openApplicationMenu(): void;
