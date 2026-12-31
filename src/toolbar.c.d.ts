export type Tool = { id: string; visible: boolean };
export function toolLabel(id: string): string;
export function toolbarDefaults(): Tool[];
export function actionPrefix(): string;
export function decodeToolbar(text: string): Tool[];
export function encodeToolbar(order: Tool[]): string;
export function changeTool(order: Tool[], index: number, step: number): Tool[];
export function withActions(order: Tool[], ids: string[]): Tool[];
