import { signal } from "ziran";
import type { Element } from "ziran";
import { startToolbar, ToolbarEditor as editor } from "./toolbar-editor.c";
import "./toolbar.css";
export const ToolbarEditor = editor as (props: {
  close: () => void;
  saveIcons: (symbolic: boolean) => void;
}) => Element;

export const toolbarEditing = signal(false);
export function editToolbar(symbolic: boolean): void {
  startToolbar(toolbarEditing, symbolic);
}
