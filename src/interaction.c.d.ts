import type { KeyEvent } from "ziran";
import type { Row, Click, Prefix, prefixKey } from "./list-input.c";
type Signal<T> = { value: T };
type Place = { name: string; path: string };
type Places = { places: Place[]; sidebar: Place[]; visible: Signal<boolean[]> };
type ClickState = { last: Click | null };
type PrefixState = { prefix: Prefix | null; hint: Signal<string> };
export function navigationState(): {
  split: Signal<boolean>; activePane: Signal<number>; middleWindow: Signal<boolean>;
  splitRatio: Signal<number>; treeVisible: Signal<boolean>;
};
export function deviceState<D, V>(devices: D, volumes: V): {
  devices: D; volumes: V; deviceBusy: Signal<boolean>; deviceError: Signal<string>;
  deviceMenu: Signal<number>; hiddenDevices: Signal<string[]>;
  automount: Signal<boolean>; volumeManager: Signal<boolean>;
};
export function placeState(home: string, resolve: (key: string, name: string) => string, recent: string): Places;
export function togglePlace(state: Places, index: number): void;
export function placeIcon(state: Places, path: string): string;
export function clickState(): ClickState;
export function resetClick(state: ClickState): void;
export function repeatedClick(state: ClickState, tab: string, pane: number, path: string,
  event: Pick<KeyEvent, "ctrlKey" | "shiftKey" | "altKey">, now: number): boolean;
export function prefixState(current: () => Parameters<typeof prefixKey>[1], dialog: Signal<{kind: string}>,
  editing: Signal<boolean>, menu: Signal<number>, context: Signal<unknown>, search: Parameters<typeof prefixKey>[6]): PrefixState;
export function resetPrefix(state: PrefixState): void;
export function expirePrefix(state: PrefixState, now: number): boolean;
export function typeahead(state: PrefixState, event: KeyEvent, rows: Row[], focused: number,
  select: (index: number) => void, now: number): boolean;
