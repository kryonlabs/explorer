import type { Element } from "ziran";
import type { MenuItem } from "ziran/mui/menu";
export function menuItems(index: number): MenuItem[];
export function runMenuShortcut(command: string): boolean;
export function openMenu(index: number): void;
export function aboutExplorer(): void;
export function MenuBar(): Element;
export function viewSwitcherMenu(icon: Element | string): Element;
