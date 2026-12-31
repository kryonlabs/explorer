import type { HandlerResult } from "ziran/desktop/desktop";
export function guestCommand(
  path: string,
  op: string,
  id: string
): {
  error?: string;
  args: string[];
  options: { timeoutMs: number; outputLimit: number };
};
export function parseHandlers(text: string, code: number): HandlerResult | null;
export function launchDocument(path: string, id: string): string;
export function pollGuestApps(): string;
export function guestMode(): { restricted: boolean; guestApps: boolean };
export function guestHandlers(path: string): Promise<HandlerResult>;
export function saveGuestDefault(path: string, id: string): Promise<boolean>;
export function launchGuest(path: string, id: string): void;
