import { viewport } from "ziran";
import type { KeyEvent } from "ziran";
import {
  activate,
  addBookmarks,
  askDelete,
  changeZoom,
  clearSelection,
  commitPrompt,
  closeContextMenu,
  closeDialog,
  closeTab,
  openContextMenu,
  context,
  copySelection,
  currentTab,
  dialog,
  confirmDelete,
  duplicateSelection,
  focusEnd,
  focusHome,
  goBack,
  goForward,
  goHome,
  goUp,
  invertSelection,
  menuIndex,
  moveFocus,
  navigateTracked,
  newTab,
  openBookmarkRename,
  openInfo,
  openPrompt,
  paste,
  previewFocused,
  promptValue,
  quitWindow,
  reload,
  selectAll,
  selectTab,
  selectedEntry,
  setMenuIndex,
  setViewMode,
  showProperties,
  spaceToggle,
  switchTab,
  toggleHidden,
  toggleMenubar,
  togglePathbar,
  toggleSidebar
} from "./store";
import { joinPath, parentPath } from "./model";

// Global keyboard dispatch, following the reference shortcut table.

const PENDING = "pending the missing C module";

const PROMPT_KINDS = "location folder file rename search pattern bookmarkRename";

// Prompt and modal dialogs are edited through the global key router: the
// native runtime does not focus dialog inputs, so the dialog value is
// maintained here and rendered by PromptDialog directly.
function handleDialogKey(event: KeyEvent): boolean {
  const kind = dialog.value.kind;
  if (PROMPT_KINDS.indexOf(kind) >= 0) {
    if (event.key === "Enter") {
      commitPrompt(promptValue.value);
      return true;
    }
    if (event.key === "Escape") {
      closeDialog();
      return true;
    }
    if (!event.ctrlKey && !event.altKey && event.key === "Backspace") {
      const value = promptValue.value;
      promptValue.value = value.length > 0 ? value.slice(0, value.length - 1) : value;
      return true;
    }
    if (!event.ctrlKey && !event.altKey && event.key.length === 1) {
      promptValue.value = promptValue.value + event.key;
      return true;
    }
    return false;
  }
  if (event.key === "Enter" || event.key === "Escape") {
    if (kind === "delete") {
      const names = dialog.value.names;
      closeDialog();
      if (event.key === "Enter") {
        confirmDelete(names);
      }
      return true;
    }
    closeDialog();
    return true;
  }
  return false;
}

export function handleKey(event: KeyEvent): boolean {
  if (dialog.value.kind !== "") {
    return handleDialogKey(event);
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
  const key = event.key;
  if (event.altKey && !event.ctrlKey) {
    return handleAlt(event, key);
  }
  if (event.ctrlKey && event.shiftKey) {
    return handleCtrlShift(event, key);
  }
  if (event.ctrlKey) {
    return handleCtrl(event, key);
  }
  if (event.shiftKey) {
    if (key === "Delete") {
      askDelete();
      return true;
    }
    if (key === "Insert") {
      paste();
      return true;
    }
    if (key === "F10") {
      const vp = viewport();
      openContextMenu(vp.width / 2, vp.height / 2, currentTab().focus);
      return true;
    }
    return false;
  }
  if (key === "F1") {
    openAbout();
    return true;
  }
  if (key === "F2") {
    beginRename();
    return true;
  }
  if (key === "F5") {
    reload();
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
    askDelete();
    return true;
  }
  if (key === "Backspace") {
    goBack();
    return true;
  }
  if (key === "Escape") {
    clearSelection();
    return true;
  }
  if (key === "Enter") {
    activate(currentTab().focus);
    return true;
  }
  if (key === " ") {
    spaceToggle();
    return true;
  }
  if (key === "Home") {
    focusHome();
    return true;
  }
  if (key === "End") {
    focusEnd();
    return true;
  }
  if (key === "ArrowUp") {
    moveFocus(-1, false, false);
    return true;
  }
  if (key === "ArrowDown") {
    moveFocus(1, false, false);
    return true;
  }
  if (key === "PageUp") {
    moveFocus(-20, false, false);
    return true;
  }
  if (key === "PageDown") {
    moveFocus(20, false, false);
    return true;
  }
  return false;
}

function handleAlt(event: KeyEvent, key: string): boolean {
  if (key === "Enter") {
    showProperties();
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
    openPrompt("location", currentTab().cwd);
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
  if (key === "N") {
    openPrompt("folder", "New Folder");
    return true;
  }
  if (key === "O") {
    openWindowFromSelection();
    return true;
  }
  if (key === "P") {
    openTabFromSelection();
    return true;
  }
  if (key === "I") {
    invertSelection();
    return true;
  }
  if (key === "Z") {
    openInfo("Redo unavailable", ["Operation history " + PENDING + ".."]);
    return true;
  }
  if (key === "W") {
    openInfo("Close all windows unavailable", ["Multiple windows " + PENDING + ".."]);
    return true;
  }
  if (key === "T") {
    switchTab(-1);
    return true;
  }
  return false;
}

function handleCtrl(event: KeyEvent, key: string): boolean {
  if (key === "a") {
    selectAll();
    return true;
  }
  if (key === "s") {
    openPrompt("pattern", "");
    return true;
  }
  if (key === "c" || key === "Insert") {
    copySelection(false);
    return true;
  }
  if (key === "x") {
    copySelection(true);
    return true;
  }
  if (key === "v") {
    paste();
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
    activate(currentTab().focus);
    return true;
  }
  if (key === "d") {
    addBookmarks();
    return true;
  }
  if (key === "l") {
    openPrompt("location", currentTab().cwd);
    return true;
  }
  if (key === "f") {
    openPrompt("search", "");
    return true;
  }
  if (key === "p") {
    previewFocused();
    return true;
  }
  if (key === "t") {
    newTab();
    return true;
  }
  if (key === "n") {
    openInfo("New window unavailable", ["Multiple windows " + PENDING + ".."]);
    return true;
  }
  if (key === "q") {
    quitWindow();
    return true;
  }
  if (key === "w") {
    closeTab();
    return true;
  }
  if (key === "z") {
    openInfo("Undo unavailable", ["Operation history " + PENDING + ".."]);
    return true;
  }
  if (key === "b") {
    toggleSidebar();
    return true;
  }
  if (key === "e") {
    toggleSidebar();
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
  openPrompt("rename", entry === undefined ? "" : entry.name);
}

function openTabFromSelection(): void {
  const entry = selectedEntry();
  if (entry !== undefined && entry.kind === "dir") {
    newTab(joinPath(currentTab().cwd, entry.name));
  }
}

function openWindowFromSelection(): void {
  const entry = selectedEntry();
  if (entry !== undefined && entry.kind === "dir") {
    openInfo("New window unavailable", [
      "Multiple windows " + PENDING + ". Ctrl+Shift+P opens the folder in a tab."
    ]);
  }
}

function openAbout(): void {
  openInfo("Explorer help", [
    "Navigate: Alt+Left/Right, Backspace, Alt+Up/Home",
    "Location: Ctrl+L or Alt+D   Search: Ctrl+F",
    "Create folder: Ctrl+Shift+N   Rename: F2",
    "Delete: Delete (permanent until the trash module lands)",
    "Cut / Copy / Paste: Ctrl+X / C / V",
    "Select all / pattern / invert: Ctrl+A / S / Shift+I",
    "Views: Ctrl+1/2/3   Zoom: Ctrl++ / - / 0",
    "Sidebar: F9   Menubar: Ctrl+M   Reload: F5",
    "Tabs: Ctrl+T / W / Tab   Preview: Ctrl+P   Properties: Alt+Enter",
    "Menus: F10 / Alt+letter   Esc closes an editor, menu or dialog"
  ]);
}
