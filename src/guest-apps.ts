import { TextDecoder } from "ziran/bytes/encoding";
import { env, runCapture } from "ziran/process/process";
import type { HandlerResult } from "ziran/desktop/desktop";
import * as guest from "./guest-apps.c";

const mode = guest.configureGuest(
  env("ZX_NAMESPACE_ROOT"),
  env("TAIJI_ROOT"),
  env("SHELL"),
  (code: number) => String.fromCharCode(code)
);
export const restricted = mode.restricted;
export const guestApps = mode.guestApps;
export { pollGuestApps } from "./guest-apps.c";

// Keep async capture and exceptions at the process binding boundary.
function capture(path: string, op: string, id: string) {
  const command = guest.guestCommand(path, op, id);
  if (command.error) throw new Error(command.error);
  return runCapture(command.args, command.options);
}
export async function guestHandlers(path: string): Promise<HandlerResult> {
  const result = await capture(path, "--handlers", "");
  const apps = guest.parseHandlers(
    new TextDecoder().decode(result.output),
    result.code
  );
  if (!apps) throw new Error("Cannot read guest applications.");
  return apps;
}
export async function saveGuestDefault(path: string, id: string): Promise<boolean> {
  return (await capture(path, "--set-default", id)).code === 0;
}
export function launchGuest(path: string, id: string): void {
  const failure = guest.launchDocument(path, id);
  if (failure) throw new Error(failure);
}
