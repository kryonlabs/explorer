import { hostLimitations } from "./capabilities";
import { commands, shortcut } from "./shortcuts";
import { openInfo } from "./store";

export function openHelp(): void {
  const lines = hostLimitations([
    "Browse folders",
    "Type / to start an absolute path or ~ for Home. Press Tab to complete a name and Enter to open it.",
    "Type a name to select it. Use Alt+Up for the parent folder, Alt+Home for Home and Alt+Left or Alt+Right for history.",
    "Search accepts * for any text and ? for one character. Right-click a match to open its location.",
    "Work with files",
    "Shift extends a selection. Ctrl toggles individual items. Rename several files together by selecting them before choosing Rename.",
    "Drag to a folder to copy. Within the window, hold Shift to move or Ctrl+Shift to create links. Review transfers in Edit → File operations.",
    "Delete moves local files to Trash when available. Shift+Delete asks to delete permanently. Check whether the server offers Trash before confirming deletion.",
    "Tabs and panes",
    "Middle-click a folder to open a tab. Switch tabs with Ctrl+Tab or Alt+1 through Alt+9. Right-click a tab for more actions.",
    "In split view, select files and use Edit to copy or move them to the other pane.",
    "Keyboard shortcuts",
    "Change bindings in Edit → Keyboard shortcuts. Press Escape to dismiss a dialog or menu.",
    "Properties   Alt+Enter",
    "Zoom in, out or reset   Ctrl++, Ctrl+− or Ctrl+0"
  ]);
  for (const command of commands) {
    const key = shortcut(command[0]);
    lines.push(command[1] + "   " + (key || "Unassigned"));
  }
  openInfo("Explorer help", lines);
}
