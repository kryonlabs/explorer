import type { Element } from "ziran";
export function managingSignal(): { value: boolean };
export function manage(): void;
export function ActionManager(props: { close: () => void }): Element;
