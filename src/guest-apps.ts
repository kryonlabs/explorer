import { parseJson } from "ziran";
import { TextDecoder } from "ziran/bytes/encoding";
import { env, poll, runCapture, spawn } from "ziran/process/process";
import { filesystem } from "ziran/namespace/filesystem";
import type { HandlerResult } from "ziran/desktop/desktop";

const root = env("ZX_NAMESPACE_ROOT");
const guest = env("TAIJI_ROOT");
const shell = env("SHELL") || "";
export const restricted = !!guest || root !== "/";
export const guestApps =
  !!guest &&
  guest.startsWith("/") &&
  guest !== "/" &&
  guest === root &&
  shell.startsWith("/");

// Explorer keeps namespace quoting through stat. Taiji takes one raw argv word.
function documentPath(path: string): string {
  if (
    !guestApps ||
    !path.startsWith("/") ||
    path.split("/").includes("..") ||
    path.includes("\0")
  )
    throw new Error("Use a file in the guest namespace.");
  const info = filesystem({ action: "stat", path });
  if (!info.ok || !info.entry || info.entry.link || info.entry.kind !== "file")
    throw new Error("Select a regular file inside the guest.");
  let raw = "";
  for (let i = 0; i < path.length; i++) {
    if (path[i] !== "\\") raw += path[i];
    else if (path[++i] === "\\") raw += "\\";
    else {
      // stat validated the hex escape. Invalid UTF-8 bytes cannot round-trip
      // through a string argument, so never open a similarly named file.
      const byte = parseInt(path.slice(i + 1, i + 3), 16);
      if (byte > 127) throw new Error("Guest applications require UTF-8 names.");
      raw += String.fromCharCode(byte);
      i += 2;
    }
  }
  return raw;
}

export async function guestHandlers(path: string): Promise<HandlerResult> {
  const result = await runCapture([shell, "--handlers", documentPath(path)], {
    timeoutMs: 5000,
    outputLimit: 1048576
  });
  const parsed = parseJson(new TextDecoder().decode(result.output));
  const apps = parsed.value as HandlerResult;
  if (
    result.code ||
    !parsed.ok ||
    !apps ||
    apps.ok !== true ||
    typeof apps.mime !== "string" ||
    typeof apps.defaultHandler !== "string" ||
    !Array.isArray(apps.handlers) ||
    apps.handlers.some(
      (app) =>
        !app ||
        typeof app.id !== "string" ||
        !app.id.endsWith(".desktop") ||
        app.id.includes("/") ||
        app.id.includes("\0") ||
        typeof app.name !== "string"
    )
  )
    throw new Error("Cannot read guest applications.");
  return apps;
}

export async function saveGuestDefault(path: string, id: string): Promise<boolean> {
  const result = await runCapture([shell, "--set-default", documentPath(path), id], {
    timeoutMs: 5000,
    outputLimit: 65536
  });
  return result.code === 0;
}

const children: { pid: number; path: string }[] = [];
export function launchGuest(path: string, id: string): void {
  const args = ["--open", documentPath(path)];
  if (id) args.push(id);
  // spawn supplies argv[0]. The child can live as long as the document window.
  const pid = spawn(shell, args);
  if (pid < 1) throw new Error("Cannot start guest application.");
  children.push({ pid, path });
}

export function pollGuestApps(): string {
  let failure = "";
  for (let i = children.length - 1; i >= 0; i--) {
    const child = children[i];
    const code = poll(child.pid);
    if (code === -1) continue;
    children.splice(i, 1);
    if (code !== 0) failure = "Guest application failed for " + child.path;
  }
  return failure;
}
