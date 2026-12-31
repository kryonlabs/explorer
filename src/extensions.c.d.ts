import type { Element } from "ziran";
import type { ExtensionQuery } from "ziran/desktop/desktop";
import type { Entry } from "./model";
export function tickExtensions(time: number): void;
export function sendSelectedFoldersOrLinks(link: boolean): void;
export function sendMenuItems(): import("ziran/mui/menu").MenuItem[];
export function showExtensions(op: ExtensionQuery["op"], explicit?: Entry[]): void;
export function offerDrop(source: string[], destination: string, move: boolean): boolean;
export function ExtensionDialog(): Element;
