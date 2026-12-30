import type { HandlerResult } from "ziran/desktop/desktop";
export function configureGuest(
  root: string | null,
  guest: string | null,
  shell: string | null,
  character: (code: number) => string
): { restricted: boolean; guestApps: boolean };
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
