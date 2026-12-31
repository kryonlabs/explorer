export type Bindings = Record<string, string>;
export function encodeBindings(map: Bindings): string;
export function decodeBindings(
  commands: string[][],
  text: string,
  actions: { shortcut?: string }[]
): Bindings;
export function withoutBookmark(map: Bindings, path: string): Bindings | null;
