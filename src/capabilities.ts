import { fileCapabilities } from "ziran/clipboard/clipboard";
import { desktopCapabilities } from "ziran/desktop/desktop";
import { filesystem } from "ziran/namespace/filesystem";

export function canCopyFiles(): boolean {
  return fileCapabilities().write;
}

export function canPasteFiles(): boolean {
  return fileCapabilities().read;
}

export function hasTrash(): boolean {
  const result = filesystem({ action: "capabilities" });
  return result.ok && result.trash === true;
}

export function hostLimitations(lines: string[]): string[] {
  if (!canCopyFiles()) {
    lines.push(
      "This host cannot write files to the clipboard; Cut and Copy are unavailable."
    );
  }
  if (!canPasteFiles()) {
    lines.push("This host cannot read files from the clipboard; Paste is unavailable.");
  }
  if (!hasTrash()) {
    lines.push(
      "This host does not provide a Trash service; Trash and Restore are unavailable."
    );
  }
  return lines;
}

// Linux reports a process's user as the owner of its folder in /proc.
export function runsAsRoot(): boolean {
  if (!desktopCapabilities().actions) return false;
  const path = "/proc/self";
  const link = filesystem({ action: "stat", path });
  if (!link.ok) return false;
  const target = filesystem({
    action: "linkTarget",
    path,
    expected: link.entry?.revision
  });
  return target.ok && target.entry?.uid === 0;
}
