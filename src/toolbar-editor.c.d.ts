import type { Element } from "ziran";
export function startToolbar(open: { value: boolean }, symbolic: boolean): void;
export function ToolbarEditor(props: {
  close: () => void;
  saveIcons: (symbolic: boolean) => void;
}): Element;
