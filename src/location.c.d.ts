import type { KeyEvent } from "ziran";
export function suggestions(): string[];
export function highlighted(): number;
export function updateLocation(text: string): void;
export function clearLocation(): void;
export function acceptLocation(text: string): void;
export function tickLocation(time: number): boolean;
export function locationKey(event: KeyEvent): boolean;
