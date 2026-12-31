import { hostLimitations } from "./capabilities";
import { displayBinding } from "./shortcuts.c";
import { shortcutCommands, shortcut } from "./shortcut-state.c";
import { openInfo } from "./store";

export function openHelp(): void {
  const lines = hostLimitations([
    "Browse folders",
    "Type / to start an absolute path or ~ for Home. Press Tab to complete a name and Enter to open it.",
    "Type the start of a name to select it. Use Up and Down to move between matches, Backspace to edit and Escape to finish.",
    "Search for words in any order. In patterns, * matches any text and ? matches one character. Right-click a match to open its location.",
    "Work with files",
    "Shift extends a selection. Ctrl toggles individual items. Rename several files together by selecting them before choosing Rename.",
    "In Bulk Rename, drag files into the preview or press Ctrl+O. Enter a pattern like *.jpg and choose Select matches to include files across pages.",
    "Drag to a folder to copy. Within the window, hold Shift to move or Ctrl+Shift to create links. Review transfers in Edit → File operations.",
    "Move to Trash keeps local files for recovery. Delete permanently asks for confirmation. Check whether the server offers Trash before confirming deletion.",
    "In Recent, Delete moves the original file to Trash. Choose Remove from Recent to clear only the history entry.",
    "Tabs and panes",
    "Middle-click a folder to open a tab. Switch tabs with Alt+1 through Alt+9. Right-click a tab for more actions.",
    "In split view, select files and use Edit to copy or move them to the other pane.",
    "Keyboard shortcuts",
    "Change bindings in Edit → Keyboard shortcuts. Press Escape to dismiss a dialog or menu."
  ]);
  for (const command of shortcutCommands()) {
    const key = shortcut(command[0]);
    lines.push(command[1] + "   " + (displayBinding(key) || "Unassigned"));
  }
  openInfo("File Manager help", lines);
}
