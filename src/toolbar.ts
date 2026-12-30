import { readData, signal, writeData } from "ziran";
import {
  actionPrefix,
  decodeToolbar,
  encodeToolbar,
  toolbarDefaults
} from "./toolbar.c";
export { toolbarDefaults, changeTool, withActions } from "./toolbar.c";

export type Tool = { id: string; visible: boolean };
export const actionTool = actionPrefix();
export const toolbar = signal<Tool[]>(toolbarDefaults());
export function loadToolbar(): void {
  toolbar.value = decodeToolbar(readData("explorer", "toolbar", "[]"));
}
export function saveToolbar(order: Tool[]): void {
  writeData("explorer", "toolbar", encodeToolbar(order));
  toolbar.value = order;
}
