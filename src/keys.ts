import { closeWindows } from "./windows";
import { activePane } from "./navigation";
import { chord, resolveShortcut } from "./shortcuts";
import { remoteCommand, newFolderHere, pasteHere } from "./network";
import { actionShortcut } from "./actions";
import { runShortcut } from "./dialogs";
import { marksOpen } from "./marks";
import { togglePreview } from "./preview-pane";
import { bulkOpen, openBulkRenamer } from "./bulk";
import { targets } from "./store";
import { preferencesOpen } from "./preferences";
import { viewport } from "ziran";
import type { KeyEvent } from "ziran";
import { hostLimitations } from "./capabilities";
import {
  activate,
  editingLocation,
  editLocation,
  editPermissions,
  editGroup,
  addBookmarks,
  askDelete,
  changeZoom,
  clearSelection,
  closeContextMenu,
  openContextMenu,
  mountedParents,
  context,
  copySelection,
  currentTab,
  dialog,
  goBack,
  goForward,
  goHome,
  goUp,
  invertSelection,
  menuIndex,
  newTab,
  openSelectedFolders,
  reopenTab,
  moveTab,
  selectTab,
  openInfo,
  openPrompt,
  openTerminalHere,
  reload,
  selectAll,
  selectedEntry,
  setMenuIndex,
  setViewMode,
  showProperties,
  switchTab,
  toggleHidden,
  toggleMenubar,
  toggleSidebar
} from "./store";
import { toLower } from "./model";

// Global keyboard dispatch, following the reference shortcut table.

import {
  closePaneTab,
  focusFiles,
  newWindow,
  otherPane,
  toggleSidePane,
  requestSplit
} from "./navigation";
import { imagePreview, previewSelection, stepPreview } from "./artwork";
import { trashSelected, undo, redo, busy, cancelOperation } from "./store";

export function handleKey(event: KeyEvent): boolean {
  const previous = currentTab();
  const handled = dispatchKey(event);
  // The file list is keyed by tab and folder. Navigation replaces the node
  // that received the shortcut, so send the next keystroke to its replacement.
  if (
    handled &&
    (currentTab().id !== previous.id || currentTab().cwd !== previous.cwd)
  ) {
    focusFiles();
  }
  return handled;
}

function dispatchKey(event: KeyEvent): boolean {
  if (
    marksOpen.value ||
    bulkOpen.value ||
    preferencesOpen.value ||
    editingLocation.value
  ) {
    return false;
  }
  if (imagePreview.value !== "") {
    if (event.key === "Escape") {
      imagePreview.value = "";
      return true;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      stepPreview(event.key === "ArrowLeft" ? -1 : 1);
      return true;
    }
    return false;
  }
  if (dialog.value.kind !== "") {
    return false;
  }
  if (context.value !== null) {
    if (event.key === "Escape") {
      closeContextMenu();
      return true;
    }
    return false;
  }
  if (menuIndex.value > 0) {
    if (event.key === "Escape" || event.key === "F10") {
      setMenuIndex(0);
      return true;
    }
    return false;
  }
  const pressed = chord(event);
  const command = resolveShortcut(pressed);
  if (!command) {
    runShortcut(pressed);
    return true;
  }
  if (command !== pressed) {
    const parts = command.split("+");
    const key = parts[parts.length - 1];
    event = {
      ...event,
      key,
      ctrlKey: parts.indexOf("Ctrl") >= 0,
      shiftKey: parts.indexOf("Shift") >= 0,
      altKey: false
    };
  }
  const key = event.key.length === 1 ? toLower(event.key) : event.key;
  if (event.ctrlKey && event.altKey)
    return runShortcut(actionShortcut(true, true, event.shiftKey, key));
  if (event.altKey && !event.ctrlKey) {
    return handleAlt(event, key);
  }
  if (event.ctrlKey && event.shiftKey) {
    return (
      handleCtrlShift(event, key) || runShortcut(actionShortcut(true, false, true, key))
    );
  }
  if (event.ctrlKey) {
    return handleCtrl(event, key);
  }
  if (event.shiftKey) {
    if (key === "Delete") {
      if (!remoteCommand(activePane.value, "delete")) askDelete();
      return true;
    }
    if (key === "Insert") {
      pasteHere();
      return true;
    }
    if (key === "F10") {
      const vp = viewport();
      const tab = currentTab();
      openContextMenu(
        vp.width / 2,
        vp.height / 2,
        tab.focus,
        mountedParents[tab.cwd] ? "remote" : "files"
      );
      return true;
    }
    return false;
  }
  if (key === "F1") {
    openAbout();
    return true;
  }
  if (key === "F3") {
    requestSplit();
    return true;
  }
  if (key === "F6") {
    otherPane();
    return true;
  }
  if (key === "F2") {
    if (!remoteCommand(activePane.value, "rename")) beginRename();
    return true;
  }
  if (key === "F4") {
    openTerminalHere();
    return true;
  }
  if (key === "F5") {
    reload();
    return true;
  }
  if (key === "F12") {
    togglePreview();
    return true;
  }
  if (key === "F9") {
    toggleSidebar();
    return true;
  }
  if (key === "F10") {
    setMenuIndex(1);
    return true;
  }
  if (key === "Delete") {
    if (!remoteCommand(activePane.value, "delete")) trashSelected();
    return true;
  }
  if (key === "Backspace") {
    goBack();
    return true;
  }
  if (key === "Escape") {
    if (busy.value) {
      cancelOperation();
    } else if (currentTab().searching) {
      reload();
    } else {
      if (!remoteCommand(activePane.value, "unselect")) clearSelection();
    }
    return true;
  }
  return false;
}

function handleAlt(event: KeyEvent, key: string): boolean {
  if (key.length === 1 && key >= "1" && key <= "9") {
    selectTab(key.charCodeAt(0) - 49);
    return true;
  }
  if (key === "Enter") {
    if (!remoteCommand(activePane.value, "properties")) showProperties();
    return true;
  }
  if (key === "ArrowLeft") {
    goBack();
    return true;
  }
  if (key === "ArrowRight") {
    goForward();
    return true;
  }
  if (key === "ArrowUp") {
    goUp();
    return true;
  }
  if (key === "Home") {
    goHome();
    return true;
  }
  if (key === "d" || key === "D") {
    editLocation();
    return true;
  }
  if (key === "f" || key === "F") {
    setMenuIndex(1);
    return true;
  }
  if (key === "e" || key === "E") {
    setMenuIndex(2);
    return true;
  }
  if (key === "v" || key === "V") {
    setMenuIndex(3);
    return true;
  }
  if (key === "g" || key === "G") {
    setMenuIndex(4);
    return true;
  }
  if (key === "b" || key === "B") {
    setMenuIndex(5);
    return true;
  }
  if (key === "h" || key === "H") {
    setMenuIndex(6);
    return true;
  }
  return false;
}

function handleCtrlShift(event: KeyEvent, key: string): boolean {
  if (key === "+" || key === "=") {
    changeZoom(1);
    return true;
  }
  if (key === "Tab") {
    switchTab(-1);
    return true;
  }
  if (key === "a") {
    if (!remoteCommand(activePane.value, "unselect")) clearSelection();
    return true;
  }
  if (key === "g") {
    editGroup();
    return true;
  }
  if (key === "e") {
    editPermissions();
    return true;
  }
  if (key === "n") {
    newFolderHere();
    return true;
  }
  if (key === "o") {
    openWindowFromSelection();
    return true;
  }
  if (key === "d") return remoteCommand(activePane.value, "download");
  if (key === "p") {
    if (!remoteCommand(activePane.value, "openTab")) openSelectedFolders(false);
    return true;
  }
  if (key === "i") {
    if (!remoteCommand(activePane.value, "invert")) invertSelection();
    return true;
  }
  if (key === "z") {
    redo();
    return true;
  }
  if (key === "w") {
    closeWindows(true);
    return true;
  }
  if (key === "PageUp" || key === "PageDown") {
    moveTab(key === "PageUp" ? -1 : 1);
    return true;
  }
  if (key === "t") {
    reopenTab();
    return true;
  }
  return false;
}

function handleCtrl(event: KeyEvent, key: string): boolean {
  if (key === "a") {
    if (!remoteCommand(activePane.value, "selectAll")) selectAll();
    return true;
  }
  if (key === "s") {
    openPrompt("pattern", "");
    return true;
  }
  if (key === "c" || key === "Insert") {
    if (!remoteCommand(activePane.value, "copy")) copySelection(false);
    return true;
  }
  if (key === "x") {
    if (!remoteCommand(activePane.value, "cut")) copySelection(true);
    return true;
  }
  if (key === "v") {
    pasteHere();
    return true;
  }
  if (key === "h") {
    toggleHidden();
    return true;
  }
  if (key === "m") {
    toggleMenubar();
    return true;
  }
  if (key === "r") {
    reload();
    return true;
  }
  if (key === "o") {
    if (!remoteCommand(activePane.value, "open")) activate(currentTab().focus);
    return true;
  }
  if (key === "d") {
    if (!remoteCommand(activePane.value, "bookmark")) addBookmarks();
    return true;
  }
  if (key === "l") {
    editLocation();
    return true;
  }
  if (key === "f") {
    openPrompt("search", "");
    return true;
  }
  if (key === "p") {
    previewSelection();
    return true;
  }
  if (key === "t") {
    newTab();
    return true;
  }
  if (key === "n") {
    newWindow(false);
    return true;
  }
  if (key === "q") {
    closeWindows(false);
    return true;
  }
  if (key === "w") {
    closePaneTab();
    return true;
  }
  if (key === "z") {
    undo();
    return true;
  }
  if (key === "b" || key === "e") {
    toggleSidePane(key === "e");
    return true;
  }
  if (key === "Tab") {
    switchTab(1);
    return true;
  }
  if (key === "PageUp") {
    switchTab(-1);
    return true;
  }
  if (key === "PageDown") {
    switchTab(1);
    return true;
  }
  if (key === "1") {
    setViewMode("icons");
    return true;
  }
  if (key === "2") {
    setViewMode("list");
    return true;
  }
  if (key === "3") {
    setViewMode("compact");
    return true;
  }
  if (key === "+" || key === "=" || key === "0") {
    changeZoom(key === "0" ? 0 : 1);
    return true;
  }
  if (key === "-") {
    changeZoom(-1);
    return true;
  }
  return false;
}

function beginRename(): void {
  const entry = selectedEntry();
  if (targets().length > 1) openBulkRenamer();
  else openPrompt("rename", entry === undefined ? "" : entry.name);
}

function openWindowFromSelection(): void {
  newWindow(true);
}

function openAbout(): void {
  openInfo(
    "Explorer help · default keys",
    hostLimitations([
      "Navigate: Alt+Left/Right, Backspace, Alt+Up/Home",
      "Location: Ctrl+L or Alt+D   Search: Ctrl+F",
      "Create folder: Ctrl+Shift+N   Rename: F2",
      "Delete: Trash   Shift+Delete: permanently remove after confirmation",
      "Cut / Copy / Paste: Ctrl+X / C / V",
      "Select all / pattern / invert: Ctrl+A / S / Shift+I",
      "Views: Ctrl+1/2/3   Zoom: Ctrl++ / - / 0",
      "Sidebar: F9   Menubar: Ctrl+M   Reload: F5",
      "Tabs: Ctrl+T / W / Tab   Preview: Ctrl+P   Properties: Alt+Enter",
      "Split: F3   Other pane: F6   New window: Ctrl+N",
      "Open Terminal here with F4 on supported desktops",
      "Menus: F10 / Alt+letter   Esc closes an editor, menu or dialog"
    ])
  );
}
