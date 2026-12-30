type Item = { disabled?: boolean; kind?: string; accessKey?: string };
export function menuTarget(key: string, items: Item[], current: number): number;
export function menuAccess(key: string, items: Item[]): number;
