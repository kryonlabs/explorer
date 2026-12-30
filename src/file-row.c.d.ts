import type { ClickEvent, Element, PointerEvent } from "ziran";
import type { NetworkLocation } from "ziran/desktop/desktop";
type Position = { pane: number; index: number };
export function linkPicture(picture: Element, size: number): Element;
export function FileGlyph(props: { folder: boolean }): Element;
export function mountedCells(props: Position & { item: NetworkLocation }, label: string, picture: Element | null, size: number, width: number): Element[];
export function fileRow(props: Position, width: number, events: {
  onPointerEnter(event: PointerEvent): boolean;
  onPointerLeave(): boolean;
  onClick(event: ClickEvent): boolean;
  onPointerDown(event: PointerEvent): boolean;
  onPointerMove(event: PointerEvent): boolean;
  onPointerUp(event: PointerEvent): void;
  onPointerCancel(): void;
  onContextMenu(event: PointerEvent): boolean;
}, layout: { icon: number; width: number; height: number }, compactName: (name: string) => string): Element;
