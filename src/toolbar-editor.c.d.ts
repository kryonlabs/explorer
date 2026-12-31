import type { Element } from "ziran";
export function toolbarEditing(): { value: boolean };
export function editToolbar(symbolic: boolean): void;
export function ToolbarEditor(props: {
  close: () => void;
  saveIcons: (symbolic: boolean) => void;
}): Element;
