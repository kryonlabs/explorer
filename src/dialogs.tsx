import type { Element } from "ziran";
import { Dialog, DialogActions, DialogBody } from "ziran/ui/dialog";
import { Popover } from "ziran/ui/popover";
import {
  activate,
  askDelete,
  clickRow,
  closeContextMenu,
  closeDialog,
  commitPrompt,
  confirmDelete,
  context,
  copySelection,
  currentTab,
  dialog,
  openPrompt,
  paste,
  promptValue,
  reload,
  selectAll,
  showProperties
} from "./store";

// Modal dialogs, the preview overlay and the context menu.

function dialogTitle(): string {
  const current = dialog.value;
  if (current.kind === "location") {
    return "Enter location";
  }
  if (current.kind === "folder") {
    return "New folder";
  }
  if (current.kind === "file") {
    return "New file";
  }
  if (current.kind === "rename") {
    return "Rename";
  }
  if (current.kind === "search") {
    return "Search files";
  }
  if (current.kind === "pattern") {
    return "Select by pattern";
  }
  if (current.kind === "bookmarkRename") {
    return "Rename bookmark";
  }
  return "";
}

function PromptDialog(): Element {
  return (
    <Dialog
      id="explorer-dialog"
      open={() => dialogTitle() !== ""}
      label={dialogTitle}
      width={() => 380}
      onCancel={closeDialog}
    >
      <DialogBody>
        <h2 className="explorer-modal-title">{dialogTitle()}</h2>
        <input
          id="explorer-dialog-input"
          value={promptValue.value}
          onInput={(value) => {
            promptValue.value = value;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              commitPrompt(promptValue.value);
              return true;
            }
            return false;
          }}
        />
      </DialogBody>
      <DialogActions>
        <button className="mui-outlined" onClick={() => closeDialog()}>
          Cancel
        </button>
        <button className="mui-filled" onClick={() => commitPrompt(promptValue.value)}>
          OK
        </button>
      </DialogActions>
    </Dialog>
  );
}

function DeleteDialog(): Element {
  const current = dialog.value;
  const names = current.kind === "delete" ? current.names : [];
  const lines: Element[] = [];
  const shown = names.length < 8 ? names.length : 8;
  for (let i = 0; i < shown; i++) {
    lines.push(<p className="explorer-modal-line">{names[i]}</p>);
  }
  const rest = names.length - shown;
  return (
    <dialog
      id="explorer-dialog"
      open
      className="explorer-modal"
      onKeyDown={(event) => (event.key === "Escape" ? closeDialog() : false)}
    >
      <h2 className="explorer-modal-title">Delete permanently?</h2>
      <p className="explorer-modal-line">
        Trash is pending the missing C module, so deletion is permanent.
      </p>
      {lines}
      <p className="explorer-modal-line" when={rest > 0}>{`and ${rest} more`}</p>
      <div className="explorer-dialog-actions">
        <button className="mui-outlined" onClick={() => closeDialog()}>
          Cancel
        </button>
        <button
          className="mui-filled mui-error"
          onClick={() => {
            closeDialog();
            confirmDelete(names);
          }}
        >
          Delete permanently
        </button>
      </div>
    </dialog>
  );
}

function InfoDialog(): Element {
  const current = dialog.value;
  const lines = current.kind === "info" ? current.lines : [];
  const body: Element[] = [];
  for (let i = 0; i < lines.length; i++) {
    body.push(<p className="explorer-modal-line">{lines[i]}</p>);
  }
  return (
    <dialog
      id="explorer-dialog"
      open
      className="explorer-modal"
      onKeyDown={(event) =>
        event.key === "Escape" || event.key === "Enter" ? closeDialog() : false
      }
    >
      <h2 className="explorer-modal-title">
        {current.kind === "info" ? current.title : ""}
      </h2>
      {body}
      <div className="explorer-dialog-actions">
        <button className="mui-filled" onClick={() => closeDialog()}>
          Close
        </button>
      </div>
    </dialog>
  );
}

function PreviewDialog(): Element {
  const current = dialog.value;
  return (
    <dialog
      id="explorer-preview"
      open
      className="explorer-modal explorer-preview"
      onKeyDown={(event) => (event.key === "Escape" ? closeDialog() : false)}
    >
      <h2 className="explorer-modal-title">
        {current.kind === "preview" ? current.title : ""}
      </h2>
      <p
        className="explorer-modal-note"
        when={current.kind === "preview" && current.note.length > 0}
      >
        {current.kind === "preview" ? current.note : ""}
      </p>
      <div className="explorer-preview-body">
        <pre className="explorer-preview-text">
          {current.kind === "preview" ? current.text : ""}
        </pre>
      </div>
      <div className="explorer-dialog-actions">
        <button className="mui-filled" onClick={() => closeDialog()}>
          Close
        </button>
      </div>
    </dialog>
  );
}

function OtherDialogs(): Element {
  const current = dialog.value;
  if (current.kind === "delete") {
    return <DeleteDialog />;
  }
  if (current.kind === "preview") {
    return <PreviewDialog />;
  }
  return current.kind === "info" ? <InfoDialog /> : <div />;
}

export function Dialogs(): Element {
  return (
    <div>
      <PromptDialog />
      <OtherDialogs />
    </div>
  );
}

type MenuEntry = { id: string; label: string };

function contextItems(index: number): MenuEntry[] {
  const tab = currentTab();
  if (index < 0) {
    return [
      { id: "newFolder", label: "New folder" },
      { id: "newFile", label: "New file" },
      { id: "paste", label: "Paste" },
      { id: "selectAll", label: "Select all" },
      { id: "reload", label: "Reload" },
      { id: "properties", label: "Folder properties" }
    ];
  }
  const entry = tab.entries[index];
  if (entry === undefined) {
    return [];
  }
  return [
    { id: "open", label: "Open" },
    { id: "cut", label: "Cut" },
    { id: "copy", label: "Copy" },
    { id: "paste", label: "Paste" },
    { id: "rename", label: "Rename" },
    { id: "delete", label: "Delete permanently" },
    { id: "properties", label: "Properties" }
  ];
}

function contextAction(id: string, index: number): void {
  if (id === "newFolder") {
    openPrompt("folder", "New Folder");
  } else if (id === "newFile") {
    openPrompt("file", "New file");
  } else if (id === "paste") {
    paste();
  } else if (id === "selectAll") {
    selectAll();
  } else if (id === "reload") {
    reload();
  } else if (id === "open") {
    activate(index);
  } else if (id === "cut") {
    copySelection(true);
  } else if (id === "copy") {
    copySelection(false);
  } else if (id === "rename") {
    const entry = currentTab().entries[index];
    openPrompt("rename", entry === undefined ? "" : entry.name);
  } else if (id === "delete") {
    askDelete();
  } else if (id === "properties") {
    if (index >= 0) {
      clickRow(index, false, false, false);
    }
    showProperties();
  }
}

export function ContextMenuPanel(): Element {
  const state = context.value;
  const position = () => {
    return { x: state === null ? 0 : state.x, y: state === null ? 0 : state.y };
  };
  const index = state === null ? -1 : state.index;
  const items = contextItems(index);
  const body: Element[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    body.push(
      <button
        className="explorer-menu-item"
        onClick={() => {
          closeContextMenu();
          contextAction(item.id, index);
        }}
      >
        {item.label}
      </button>
    );
  }
  return (
    <Popover
      id="explorer-context"
      position={position}
      open={() => context.value !== null}
      onClose={() => closeContextMenu()}
      width={200}
      className="explorer-menu"
    >
      {body}
    </Popover>
  );
}
