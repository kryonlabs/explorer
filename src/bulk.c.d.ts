import type { Element, KeyEvent } from "ziran";
import type { Entry } from "./model";

export function batchView(bindings: object): Element;
export function pickerView(bindings: object): Element;
export function bulkSignal(): { value: boolean };
export function BulkRenamer(): Element;
export function bulkKey(event: KeyEvent): boolean;
export function openBulkRenamer(initial?: Entry[], server?: boolean): void;
export function renameSelected(forceBulk?: boolean): void;
export function addBatchPaths(paths: string[]): void;
export function chooseFiles(paths: string[]): void;
export function pickingFiles(): boolean;
export function closePicker(): void;
export function tickPicker(time: number): boolean;
export function BulkPicker(props: { add: (items: Entry[]) => void }): Element;
