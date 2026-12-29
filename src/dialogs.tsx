import { menuTarget } from "./menu-navigation";
import { guestApps } from "./guest-apps";
import { serverAddress } from "./locations";
import { mountedPreview } from "./server-preview";
import { showDelete } from "./preferences";
import { confirmWindowClose } from "./windows";
import { openItemLocation } from "./startup";
import { activePane, confirmClosePane } from "./navigation";
import { shortcutLabel } from "./shortcuts";
import { enterLocation, deviceChoices, toggleDevice, volumeAt } from "./devices";
import {
  remoteCommand,
  canEditServerPermissions,
  editServerPermissions,
  serverProgress,
  serverQueue,
  queuedServerLabel,
  removeServerBatch,
  canPauseServer,
  serverPaused,
  toggleServerPause,
  stopDiscovery,
  skipServerFailure,
  repeatServerChoice,
  renameServerTransfer,
  renameRemote,
  remoteName,
  chooseRemoteApplication,
  deleteRemoteItems,
  openServerItems,
  networkRows,
  networkListing,
  selectedLocations,
  newFolderHere,
  newFileHere,
  pasteHere,
  submitRemotePrompt,
  serverSpace,
  type ServerSpace
} from "./network";
import { mountedParents, canSortBy, sortCommand, sortOptions,
  canSearchWithCatfish,
  searchWithCatfish
} from "./store";
import { openMarks } from "./marks";
import {
  isRecent,
  searchSubfolders,
  toggleSearchSubfolders,
  matchAccents,
  matchCase
} from "./store";
import { ExtensionDialog, showExtensions } from "./extensions";
import { renameSelected } from "./bulk";
import {
  actions,
  actionMenu,
  actionMatches
} from "./actions";
import { actionSelection, runAction } from "./run-action";
import { error } from "./store";
import { baseName, formatSize, parentPath } from "./model";
import { focus, viewport } from "ziran";
import type { Element } from "ziran";
import { Dialog, DialogActions, DialogBody } from "ziran/ui/dialog";
import { Popover } from "ziran/ui/popover";
import { desktopCapabilities } from "ziran/desktop/desktop";
import { sidebarPlaces, visiblePlaces, togglePlace } from "./places";
import { canCopyFiles, canPasteFiles, hasTrash } from "./capabilities";
import {
  activate,
  openSelectedFolders,
  openWithApplication,
  sidebarFolderAction,
  inspectFolder,
  insideTrash,
  statusOptions,
  statusFields,
  emptyTrash,
  toggleStatusField,
  askDelete,
  entryPath,
  newTab,
  renamePreview,
  closeContextMenu,
  closeDialog,
  commitPrompt,
  confirmDelete,
  confirmRestoreParents,
  skipConflict,
  applyConflicts,
  replaceConflict,
  mergeConflict,
  confirmDefault,
  confirmOpen,
  operations,
  queued,
  removeQueued,
  paused,
  togglePause,
  secondProgress,
  secondPaused,
  pauseSecond,
  cancelSecond,
  progress,
  busy,
  cancelOperation,
  canRun,
  editLauncher,
  chooseLauncherRename,
  isLauncher,
  askRun,
  confirmRun,
  permissionPreview,
  permissionShortcut,
  permissionAction,
  adjustPermissions,
  permissionSet,
  permissionMixed,
  mixedPermissions,
  resetPermissionChanges,
  togglePermission,
  recursivePermissions,
  childMode,
  editPermissions,
  editGroup,
  groupChoices,
  nameDocument,
  templatePage,
  templateFolder,
  chooseTemplate,
  confirmTemplates,
  explainTemplates,
  toggleTemplateHelp,
  context,
  copySelection,
  duplicateSelection,
  makeLink,
  currentTab,
  dialog,
  promptValue,
  reload,
  selectAll,
  propertyError,
  submitRenameNames,
  propertyPage,
  propertyPageSize,
  showProperties
} from "./store";

import {
  artwork,
  sidebarImage,
  imagePreview,
  imageRevision,
  previewFit,
  previewScale,
  PREVIEW_SIZE,
  previewSelection,
  stepPreview
} from "./artwork";
import {
  removeFromRecent,
  trashSelected,
  restoreToFolder,
  restoreSelected,
  isTrash,
  canChooseApplication,
  selectGuestApplication,
  targets,
  openWith,
  openTerminalHere
} from "./store";
import {
  active,
  tabs,
  bookmarks,
  hiddenBookmarks,
  bookmarkLabel,
  toggleBookmark,
  moveBookmark,
  removeBookmark,
  openBookmarkRename,
  jumpHistory,
  moveTab,
  closeOtherTabs,
  canOpenWindow,
  reopenTab,
  canReopen
} from "./store";
import {
  focusFiles,
  canDetach,
  detachTab,
  openFolderWindow,
  newWindow,
  closePaneTab,
  moveTabToOtherPane
} from "./navigation";
// Modal dialogs, the preview overlay and the context menu.

// A rename or navigation can replace the row that opened the dialog.
// Keep subsequent shortcuts in the active pane even when that row is gone.
function dismissDialog(): void {
  closeDialog();
  focusFiles();
}

function submitPrompt(): void {
  if (!submitRemotePrompt(activePane.value)) commitPrompt(promptValue.value);
  if (dialog.value.kind === "") focusFiles();
}

function dialogTitle(): string {
  const current = dialog.value;
  if (current.kind === "remoteName") return current.title;
  if (current.kind === "location") {
    return "Enter location";
  }
  if (current.kind === "folder") {
    return current.text && current.text !== currentTab().cwd
      ? "New folder in " + current.text
      : "New folder";
  }
  if (current.kind === "restoreTo") return "Restore to folder";
  if (current.kind === "changeGroup") return "Change group";
  if (current.kind === "permissions") return "Change permissions";
  if (current.kind === "conflict") return "File conflict";
  if (current.kind === "document") return "Create document";
  if (current.kind === "file") {
    return "New file";
  }
  if (current.kind === "rename") {
    return current.names.length > 1
      ? "Rename " + current.names.length + " items"
      : "Rename";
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

function PermissionControls(): Element {
  const rows: Element[] = [];
  if (dialog.value.kind === "permissions") {
    const labels = ["Owner", "Group", "Others"];
    const actions = ["Read", "Write", "Execute"];
    for (let i = 0; i < 3; i++) {
      const buttons: Element[] = [];
      for (let j = 0; j < 3; j++) {
        const bit = 1 << (8 - i * 3 - j);
        buttons.push(
          <button
            disabled={
              !!permissionAction.value ||
              (!mixedPermissions() && promptValue.value.length !== 3)
            }
            aria-pressed={permissionSet(bit)}
            aria-label={
              labels[i] + " " + actions[j] + (permissionMixed(bit) ? ", mixed" : "")
            }
            onClick={() => togglePermission(bit)}
          >
            {permissionMixed(bit) ? "− " : permissionSet(bit) ? "✓ " : ""}
            {actions[j]}
          </button>
        );
      }
      rows.push(
        <div className="explorer-preview-tools">
          <span>{labels[i]}</span>
          {buttons}
        </div>
      );
    }
  }
  return (
    <div when={dialog.value.kind === "permissions"}>
      {rows}
      <button
        when={!!permissionShortcut()}
        aria-pressed={!!permissionAction.value}
        onClick={adjustPermissions}
      >
        {permissionAction.value ? "✓ " : ""}
        {permissionShortcut() === "correct"
          ? "Correct folder permissions"
          : permissionShortcut() === "allow"
            ? "Allow everyone to run as a program"
            : "Remove execute permission for everyone"}
      </button>
      <button
        when={
          !!dialog.value.foldersOnly && !permissionAction.value && !mixedPermissions()
        }
        aria-pressed={recursivePermissions.value}
        onClick={() => {
          recursivePermissions.value = !recursivePermissions.value;
        }}
      >
        {recursivePermissions.value ? "✓ " : ""}Apply to contents including hidden files
      </button>
      <div
        when={
          !!dialog.value.foldersOnly &&
          recursivePermissions.value &&
          !mixedPermissions()
        }
      >
        <p className="explorer-modal-line">File mode for all enclosed files</p>
        <input
          aria-label="Enclosed file permissions"
          value={childMode.value}
          onInput={(value) => {
            childMode.value = value;
          }}
        />
      </div>
    </div>
  );
}

// Ctrl+S options belong to this prompt. Ctrl+F options are preferences.
function caseEnabled(): boolean {
  return dialog.value.kind === "pattern" ? !!dialog.value.patternCase : matchCase.value;
}
function accentsEnabled(): boolean {
  return dialog.value.kind === "pattern"
    ? !!dialog.value.patternAccents
    : matchAccents.value;
}

function PromptDialog(): Element {
  return (
    <Dialog
      id="explorer-dialog"
      open={() => dialogTitle() !== ""}
      label={dialogTitle}
      width={() =>
        dialog.value.kind === "conflict" || dialog.value.kind === "permissions"
          ? 490
          : 380
      }
      onCancel={dismissDialog}
    >
      <DialogBody>
        <h2 className="explorer-modal-title">{dialogTitle()}</h2>
        <p className="explorer-modal-line" when={dialog.value.kind === "permissions"}>
          {dialog.value.kind === "permissions" ? dialog.value.text : ""}
        </p>
        <p className="explorer-modal-line" when={dialog.value.kind === "conflict"}>
          {dialog.value.kind === "conflict"
            ? "Already in use: " + dialog.value.text
            : ""}
        </p>
        <input
          id="explorer-dialog-input"
          textSelection={dialog.value.textSelection}
          aria-label={dialogTitle()}
          disabled={dialog.value.kind === "permissions" && !!permissionAction.value}
          autoFocus={true}
          value={promptValue.value}
          onInput={(value) => {
            if (dialog.value.kind === "permissions") resetPermissionChanges();
            promptValue.value = value;
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              submitPrompt();
              return true;
            }
            return false;
          }}
        />
        <div
          className="explorer-action-options"
          when={dialog.value.kind === "search" || dialog.value.kind === "pattern"}
        >
          <button
            when={dialog.value.kind === "search" && !isRecent()}
            aria-pressed={searchSubfolders()}
            onClick={() => {
              toggleSearchSubfolders();
              focus("explorer-dialog-input");
            }}
          >
            {searchSubfolders() ? "✓ " : ""}Include subfolders
          </button>
          <button
            when={dialog.value.kind === "search" && canSearchWithCatfish()}
            onClick={() => searchWithCatfish(promptValue.value)}
          >
            Search with Catfish…
          </button>
          <button
            aria-pressed={caseEnabled()}
            onClick={() => {
              if (dialog.value.kind === "pattern")
                dialog.value = { ...dialog.value, patternCase: !caseEnabled() };
              else matchCase.value = !matchCase.value;
              focus("explorer-dialog-input");
            }}
          >
            {caseEnabled() ? "✓ " : ""}Match case
          </button>
          <button
            aria-pressed={accentsEnabled()}
            onClick={() => {
              if (dialog.value.kind === "pattern")
                dialog.value = { ...dialog.value, patternAccents: !accentsEnabled() };
              else matchAccents.value = !matchAccents.value;
              focus("explorer-dialog-input");
            }}
          >
            {accentsEnabled() ? "✓ " : ""}Match diacritics
          </button>
        </div>
        <p className="explorer-modal-line" when={dialog.value.kind === "permissions"}>
          {permissionPreview()}
        </p>
        <PermissionControls />
        {dialog.value.kind === "changeGroup" ? (
          <div>
            <p className="explorer-modal-line">{dialog.value.text}</p>
            <p className="explorer-modal-note">
              Choose a group or enter its ID. Undo requires permission to restore the
              previous group.
            </p>
            <div style="height:180px;overflow:auto;display:flex;flex-direction:column">
              {groupChoices.value.map((option) => (
                <button
                  aria-pressed={promptValue.value === (option.name || "" + option.gid)}
                  onClick={() => {
                    promptValue.value = option.name || "" + option.gid;
                    focus("explorer-dialog-input");
                  }}
                >
                  {option.name
                    ? option.name + " (" + option.gid + ")"
                    : "" + option.gid}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <p className="explorer-modal-note" when={dialog.value.kind === "permissions"}>
          {dialog.value.remoteItems && recursivePermissions.value
            ? "Symbolic links are skipped. "
            : ""}
          {mixedPermissions()
            ? "Toggle a permission to grant or remove it for everyone selected. Enter a three-digit mode to set all permissions."
            : permissionAction.value === "correct"
              ? "Restore owner read and entry. Group and others may enter only if they can read. Contents stay unchanged."
              : "Manual modes apply to all selected items. Removing read access can prevent reopening an item."}
        </p>
        {dialog.value.kind === "conflict"
          ? dialog.value.lines.map((line) => (
              <p className="explorer-modal-line">{line}</p>
            ))
          : undefined}
        <div
          className="explorer-preview-tools"
          when={!!dialog.value.replacement || !!dialog.value.merge}
        >
          <button
            when={!!dialog.value.merge}
            onClick={() => {
              mergeConflict();
              if (!dialog.value.kind) focusFiles();
            }}
          >
            Merge folders
          </button>
          <button
            when={!!dialog.value.merge}
            onClick={() => {
              mergeConflict(true);
              if (!dialog.value.kind) focusFiles();
            }}
          >
            Merge all folders
          </button>
          <button
            when={!!dialog.value.replacement}
            onClick={() => {
              replaceConflict(false);
              if (!dialog.value.kind) focusFiles();
            }}
          >
            Replace
          </button>
          <button
            when={!!dialog.value.replacement && dialog.value.index > 1}
            onClick={() => {
              replaceConflict(true);
              if (!dialog.value.kind) focusFiles();
            }}
          >
            Replace all files
          </button>
        </div>
        <div
          className="explorer-preview-tools"
          when={dialog.value.kind === "conflict" && dialog.value.index > 1}
        >
          <button
            className="mui-outlined"
            onClick={() => {
              applyConflicts(false);
              if (!dialog.value.kind) focusFiles();
            }}
          >
            Skip all
          </button>
          <button
            className="mui-outlined"
            disabled={!dialog.value.value}
            onClick={() => {
              applyConflicts(true);
              if (!dialog.value.kind) focusFiles();
            }}
          >
            Keep both for all
          </button>
        </div>
        {renamePreview().map((line) => (
          <div className="explorer-modal-line">{line}</div>
        ))}
        <div className="explorer-modal-note" when={dialog.value.note !== ""}>
          {dialog.value.note}
        </div>
      </DialogBody>
      <DialogActions>
        <button className="mui-outlined" onClick={dismissDialog}>
          Cancel
        </button>
        <button
          className="mui-outlined"
          when={dialog.value.kind === "conflict"}
          onClick={() => {
            skipConflict();
            if (dialog.value.kind === "") focusFiles();
          }}
        >
          Skip
        </button>
        <button className="mui-filled" onClick={submitPrompt}>
          {dialog.value.kind === "conflict" ? "Keep both" : "OK"}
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
    <Dialog
      id="explorer-delete"
      open={() => true}
      label={() => (current.title === "" ? "Delete permanently?" : current.title)}
      width={() => 420}
      onCancel={dismissDialog}
    >
      <h2 className="explorer-modal-title">
        {current.title === "" ? "Delete permanently?" : current.title}
      </h2>
      <p className="explorer-modal-line">
        {current.toTrash
          ? current.remoteItems
            ? "The server manages recovery of these items."
            : "You can restore these items from Trash."
          : current.confirmDownloads
            ? "This permanently deletes the local copies. The server originals stay in place."
            : "These items will be permanently removed. This cannot be undone."}
      </p>
      {lines}
      <p className="explorer-modal-line" when={rest > 0}>{`and ${rest} more`}</p>
      <div className="explorer-dialog-actions">
        <button className="mui-outlined" autoFocus={true} onClick={dismissDialog}>
          Cancel
        </button>
        <button
          className={current.toTrash ? "mui-filled" : "mui-filled mui-error"}
          onClick={() => {
            dismissDialog();
            if (current.confirmDownloads) current.confirmDownloads();
            else if (current.remoteItems)
              deleteRemoteItems(current.remoteItems, current.toTrash);
            else confirmDelete(names);
          }}
        >
          {current.toTrash ? "Move to Trash" : "Delete permanently"}
        </button>
      </div>
    </Dialog>
  );
}

function renameFromProperties(): void {
  const current = dialog.value;
  const entry = current.renameItem;
  const name = promptValue.value;
  if (!entry || entry.name === name) return;
  const remote = current.remoteItems?.[0];
  if (remote) {
    if (renameRemote(remote, name)) closeDialog();
    else propertyError.value = error.value;
  } else if (entry.path) {
    propertyError.value = submitRenameNames([entry], [entry.path], [name]);
  }
  if (!dialog.value.kind) focusFiles();
  else focus("explorer-property-name");
}

function VolumeUsage(props: { volume?: ServerSpace }): Element | null {
  const volume = props.volume;
  if (!volume || volume.size <= 0) return null;
  const used = Math.max(0, volume.size - volume.free);
  const share = Math.floor((used * 100) / volume.size);
  return (
    <div>
      <p className="explorer-modal-line">Capacity: {formatSize(volume.size)}</p>
      <p className="explorer-modal-line">
        {"Usage: " +
          formatSize(used) +
          " used (" +
          share +
          "%) · " +
          formatSize(volume.free) +
          " free (" +
          (100 - share) +
          "%)"}
      </p>
      <div className="explorer-usage" aria-hidden="true">
        <div className="explorer-usage-part" style={"width:" + share + "%"} />
      </div>
    </div>
  );
}

function InfoDialog(): Element {
  const current = dialog.value;
  const items = current.propertyItems || [];
  const remote = current.remoteItems;
  const document = remote
    ? remote.length === 1 && remote[0].file && !remote[0].link
    : items.length === 1 && items[0].kind === "file";
  const lines = current.kind === "info" ? current.lines : [];
  const body: Element[] = [];
  const editing = !!current.renameItem && current.renameItem.name !== promptValue.value;
  if (current.renameItem) {
    body.push(
      <div className="explorer-property-row">
        <span>Name</span>
        <input
          id="explorer-property-name"
          aria-label="Name"
          autoFocus={true}
          textSelection={current.textSelection}
          value={promptValue.value}
          onInput={(value) => {
            propertyError.value = "";
            promptValue.value = value;
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return false;
            renameFromProperties();
            return true;
          }}
        />
        <button disabled={!editing} onClick={renameFromProperties}>
          Rename
        </button>
      </div>
    );
    if (propertyError.value)
      body.push(<p className="explorer-modal-line">{propertyError.value}</p>);
  }
  for (let i = 0; i < lines.length; i++) {
    body.push(<p className="explorer-modal-line">{lines[i]}</p>);
  }
  if (current.volumePath)
    body.push(<VolumeUsage volume={volumeAt(current.volumePath)} />);
  else if (current.kind === "info" && remote?.length === 1 && remote[0].browse)
    body.push(<VolumeUsage volume={serverSpace(currentTab().cwd)} />);
  const total = current.propertySelection?.length ?? 0;
  if (total) {
    for (const name of current.names)
      body.push(<p className="explorer-modal-line">{name}</p>);
    if (total > propertyPageSize)
      body.push(
        <div className="explorer-dialog-actions">
          <button
            disabled={!current.index}
            onClick={() => propertyPage(current.index - propertyPageSize)}
          >
            Previous
          </button>
          <span>
            {String(current.index + 1) +
              "–" +
              (current.index + current.names.length) +
              " of " +
              total}
          </span>
          <button
            disabled={current.index + propertyPageSize >= total}
            onClick={() => propertyPage(current.index + propertyPageSize)}
          >
            Next
          </button>
        </div>
      );
  }
  return (
    <Dialog
      id="explorer-info"
      open={() => true}
      label={() => current.title}
      scrollable={true}
      width={() => 520}
      onCancel={dismissDialog}
    >
      <h2 className="explorer-modal-title">
        {current.kind === "info" ? current.title : ""}
      </h2>
      <DialogBody>{body}</DialogBody>
      <div className="explorer-dialog-actions" when={items.length > 0}>
        <button
          disabled={editing}
          onClick={() => {
            closeDialog();
            openMarks(items);
          }}
        >
          Emblems and highlighting…
        </button>
        <button
          when={items.length > 0 && desktopCapabilities().extensions}
          disabled={editing}
          onClick={() => {
            closeDialog();
            showExtensions("propertyPages", items);
          }}
        >
          Additional properties…
        </button>
      </div>
      <div className="explorer-dialog-actions">
        <button
          when={
            remote
              ? canEditServerPermissions(remote)
              : items.length > 0 && items[0].mode !== undefined
          }
          disabled={busy.value || editing}
          onClick={() => {
            closeDialog();
            if (remote) editServerPermissions(remote);
            else editPermissions(items);
          }}
        >
          Permissions…
        </button>
        <button
          when={items.length > 0 && items[0].gid !== undefined}
          disabled={busy.value || editing}
          onClick={() => {
            closeDialog();
            editGroup(items);
          }}
        >
          Group…
        </button>
        <button
          when={!!document && canChooseApplication()}
          disabled={editing}
          onClick={() => {
            closeDialog();
            if (remote) chooseRemoteApplication(remote, true);
            else openWith(true, items[0]);
            if (!dialog.value.kind) focusFiles();
          }}
        >
          Default app…
        </button>
        <button
          autoFocus={!current.renameItem}
          className="mui-filled"
          onClick={dismissDialog}
        >
          {editing ? "Cancel" : "Close"}
        </button>
      </div>
    </Dialog>
  );
}

function PreviewDialog(): Element {
  const current = dialog.value;
  return (
    <Dialog
      id="explorer-preview"
      open={() => true}
      label={() => current.title}
      width={() => 700}
      scrollable
      onCancel={dismissDialog}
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
        <button className="mui-filled" onClick={dismissDialog}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

function OtherDialogs(): Element {
  if (dialog.value.kind === "extensions") return <ExtensionDialog />;
  const current = dialog.value;
  if (current.kind === "launcherRename") {
    return (
      <Dialog
        id="explorer-launcher-rename"
        open={() => true}
        label={() => "Rename launcher"}
        width={() => 460}
        onCancel={dismissDialog}
      >
        <DialogBody>
          <h2 className="explorer-modal-title">Rename {current.value}</h2>
          <p className="explorer-modal-line">
            Change the name shown for the launcher or rename the file itself?
          </p>
        </DialogBody>
        <DialogActions>
          <button
            className="mui-filled"
            autoFocus={true}
            onClick={() => {
              chooseLauncherRename(true);
              focusFiles();
            }}
          >
            Rename launcher
          </button>
          <button onClick={() => chooseLauncherRename(false)}>Rename file</button>
          <button className="mui-outlined" onClick={dismissDialog}>
            Cancel
          </button>
        </DialogActions>
      </Dialog>
    );
  }
  if (current.kind === "serverPreview") {
    const preview =
      mountedPreview.value.uri === current.remoteItems?.[0].uri
        ? mountedPreview.value
        : undefined;
    return (
      <Dialog
        id="explorer-server-preview"
        open={() => true}
        label={() => current.title}
        width={() => 720}
        scrollable
        onCancel={dismissDialog}
      >
        <DialogBody>
          <h2 className="explorer-modal-title">{current.title}</h2>
          {preview?.image !== undefined ? (
            <img
              className="explorer-image fit"
              src={preview.image}
              alt={current.title}
            />
          ) : null}
          {preview?.dimensions ? <p>{preview.dimensions}</p> : null}
          {preview?.text !== undefined ? (
            <pre className="explorer-preview-text">{preview.text}</pre>
          ) : null}
          {preview?.error ? <p>{preview.error}</p> : null}
        </DialogBody>
        <DialogActions>
          <button autoFocus={true} onClick={dismissDialog}>
            Close
          </button>
        </DialogActions>
      </Dialog>
    );
  }
  if (current.kind === "serverFailure") {
    const title = current.value
      ? "A file or folder already exists"
      : "Server operation failed";
    return (
      <Dialog
        id="explorer-server-failure"
        open={() => true}
        label={() => title}
        scrollable={true}
        width={() => 540}
        onCancel={dismissDialog}
      >
        <DialogBody>
          <h2 className="explorer-modal-title">{title}</h2>
          <p className="explorer-modal-line">{current.note}</p>
          <p className="explorer-modal-line">{current.text}</p>
          <p when={!!current.replaceable} className="explorer-modal-line">
            Replacing {current.value} may permanently remove the existing file. Enter
            a different name to keep both.
          </p>
          <p when={!!current.mergeable} className="explorer-modal-line">
            Merging combines folders and asks about conflicting files. Completed copies
            stay in place.
          </p>
          {current.value ? (
            <input
              id="explorer-server-copy-name"
              aria-label="New destination name"
              autoFocus={true}
              value={promptValue.value}
              onInput={(value) => {
                promptValue.value = value;
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return false;
                renameServerTransfer();
                return true;
              }}
            />
          ) : null}
          <div
            className="explorer-preview-tools"
            when={(current.index > 0 || !!current.nestedConflict) && !!current.value}
          >
            <button className="mui-outlined" onClick={() => repeatServerChoice("skip")}>
              Skip all
            </button>
            <button className="mui-outlined" onClick={() => repeatServerChoice("keep")}>
              Keep both for all
            </button>
            <button
              className="mui-outlined"
              when={!!current.replaceable}
              onClick={() => repeatServerChoice("replace")}
            >
              Replace all files
            </button>
            <button
              className="mui-outlined"
              when={!!current.mergeable}
              onClick={() => repeatServerChoice("merge")}
            >
              Merge all folders
            </button>
          </div>
          <p when={current.index > 0} className="explorer-modal-line">
            {current.index === 1
              ? "One item remains."
              : current.index + " items remain."}
          </p>
        </DialogBody>
        <DialogActions>
          <button autoFocus={!current.value} onClick={dismissDialog}>
            {current.index || current.nestedConflict ? "Cancel remaining" : "Cancel"}
          </button>
          <button
            when={current.index > 0 || !!current.nestedConflict}
            onClick={skipServerFailure}
          >
            Skip
          </button>
          <button
            when={!!current.replaceable}
            onClick={() => repeatServerChoice("replace", false)}
          >
            Replace
          </button>
          <button
            when={!!current.mergeable}
            onClick={() => repeatServerChoice("merge", false)}
          >
            Merge folders
          </button>
          <button when={!!current.value} onClick={renameServerTransfer}>
            Keep both
          </button>
        </DialogActions>
      </Dialog>
    );
  }
  if (current.kind === "operations") {
    return (
      <Dialog
        id="explorer-jobs"
        open={() => true}
        label={() => "File operations"}
        scrollable={true}
        width={() => 540}
        onCancel={dismissDialog}
      >
        <DialogBody>
          <h2 className="explorer-modal-title">File operations</h2>
          {busy.value ? (
            <div>
              <p className="explorer-modal-line">{progress.value}</p>
              <div className="explorer-dialog-actions">
                <button onClick={togglePause}>
                  {paused.value ? "Resume" : "Pause"}
                </button>
                <button onClick={cancelOperation}>Cancel operation</button>
              </div>
            </div>
          ) : null}
          {serverProgress() ? (
            <div>
              <p className="explorer-modal-line">{serverProgress()}</p>
              <div className="explorer-dialog-actions">
                <button when={canPauseServer()} onClick={toggleServerPause}>
                  {serverPaused.value ? "Resume" : "Pause"}
                </button>
                <button onClick={stopDiscovery}>Cancel server operation</button>
              </div>
            </div>
          ) : null}
          {secondProgress.value ? (
            <div>
              <p className="explorer-modal-line">{secondProgress.value}</p>
              <div className="explorer-dialog-actions">
                <button onClick={pauseSecond}>
                  {secondPaused.value ? "Resume" : "Pause"}
                </button>
                <button onClick={cancelSecond}>Cancel operation</button>
              </div>
            </div>
          ) : null}
          {serverQueue.value.map((batch, i) => (
            <div>
              <p className="explorer-modal-line">{queuedServerLabel(batch)}</p>
              <button onClick={() => removeServerBatch(i)}>Remove from queue</button>
            </div>
          ))}
          {queued.value.length ? (
            <p className="explorer-modal-line">
              Waiting transfers start when you close this window.
            </p>
          ) : null}
          {queued.value.map((batch, i) => (
            <div>
              <p className="explorer-modal-line">
                {batch.label +
                  " · " +
                  batch.tasks.length +
                  " · " +
                  batch.tasks[0].path +
                  " → " +
                  batch.tasks[0].destination}
              </p>
              <button onClick={() => removeQueued(i)}>Remove from queue</button>
            </div>
          ))}
          {operations.value.length ? (
            <h2 className="explorer-modal-title">Recent operations</h2>
          ) : null}
          {operations.value.map((line) => (
            <p className="explorer-modal-line">{line}</p>
          ))}
          {!busy.value &&
          !secondProgress.value &&
          !serverProgress() &&
          !serverQueue.value.length &&
          !queued.value.length &&
          !operations.value.length ? (
            <p className="explorer-modal-line">No file operations this session.</p>
          ) : null}
        </DialogBody>
        <DialogActions>
          <button
            disabled={!operations.value.length}
            onClick={() => {
              operations.value = [];
            }}
          >
            Clear history
          </button>
          <button autoFocus={true} onClick={dismissDialog}>
            Close
          </button>
        </DialogActions>
      </Dialog>
    );
  }
  if (current.kind === "sort") {
    const tab = currentTab();
    const fields = sortOptions.filter((field) => canSortBy(field.mode));
    return (
      <Dialog
        id="explorer-sort"
        scrollable
        open={() => true}
        label={() => "Sort by"}
        width={() => 400}
        onCancel={dismissDialog}
      >
        <DialogBody>
          <h2 className="explorer-modal-title">Sort by</h2>
          {fields.map((field) => (
            <button
              autoFocus={tab.sortMode === field.mode}
              aria-pressed={tab.sortMode === field.mode}
              onClick={() => sortCommand(field.mode)}
            >
              {(tab.sortMode === field.mode ? "✓ " : "") +
                shortcutLabel(field.label, "menu.sort." + field.mode)}
            </button>
          ))}
          <div className="explorer-preview-tools">
            <button
              aria-pressed={!tab.sortReverse}
              onClick={() => sortCommand("ascending")}
            >
              {shortcutLabel(
                tab.sortReverse ? "Ascending" : "✓ Ascending",
                "menu.sort.ascending"
              )}
            </button>
            <button
              aria-pressed={tab.sortReverse}
              onClick={() => sortCommand("descending")}
            >
              {shortcutLabel(
                tab.sortReverse ? "✓ Descending" : "Descending",
                "menu.sort.descending"
              )}
            </button>
          </div>
        </DialogBody>
        <DialogActions>
          <button onClick={dismissDialog}>Done</button>
        </DialogActions>
      </Dialog>
    );
  }
  if (current.kind === "aboutTemplates") {
    return (
      <Dialog
        id="explorer-about-templates"
        open={() => true}
        label={() => current.title}
        width={() => 470}
        scrollable
        onCancel={dismissDialog}
      >
        <DialogBody>
          <h2 className="explorer-modal-title">{current.title}</h2>
          <p>
            Save a document in this folder, then choose File → Create from template in
            any local folder to make a copy. The original stays here.
          </p>
          <p>{current.value}</p>
          <button aria-pressed={!explainTemplates.value} onClick={toggleTemplateHelp}>
            {explainTemplates.value ? "" : "✓ "}Don’t show this explanation again
          </button>
        </DialogBody>
        <DialogActions>
          <button className="mui-outlined" onClick={dismissDialog}>
            Cancel
          </button>
          <button
            className="mui-filled"
            disabled={current.index === 1 && busy.value}
            onClick={() => {
              confirmTemplates();
              focusFiles();
            }}
          >
            {current.text}
          </button>
        </DialogActions>
      </Dialog>
    );
  }
  if (current.kind === "guestChooser" && current.applications) {
    return (
      <Dialog
        id="explorer-applications"
        open={() => true}
        label={() => current.title}
        width={() => 420}
        scrollable
        onCancel={dismissDialog}
      >
        <DialogBody>
          <h2 className="explorer-modal-title">{current.title}</h2>
          <p>{current.text}</p>
          {current.applications.map((app) => (
            <button
              className="explorer-menu-item"
              onClick={() => selectGuestApplication(app)}
            >
              {app.name + (app.id === current.value ? " (default)" : "")}
            </button>
          ))}
        </DialogBody>
        <DialogActions>
          <button onClick={dismissDialog}>Cancel</button>
        </DialogActions>
      </Dialog>
    );
  }
  if (current.kind === "templates") {
    return (
      <Dialog
        id="explorer-templates"
        open={() => true}
        label={() => "Choose a template"}
        width={() => 420}
        scrollable
        onCancel={dismissDialog}
      >
        <DialogBody>
          <h2 className="explorer-modal-title">{current.title}</h2>
          <button
            when={current.value !== templateFolder}
            onClick={() => templatePage(0)}
          >
            Up one folder
          </button>
          <p when={!!current.text}>{current.text}</p>
          {current.names.map((name, index) => (
            <button className="explorer-menu-item" onClick={() => nameDocument(index)}>
              {name}
            </button>
          ))}
        </DialogBody>
        <DialogActions>
          <button when={current.index > 0} onClick={() => templatePage(-1)}>
            Previous
          </button>
          <button when={!!current.note} onClick={() => templatePage(1)}>
            Next
          </button>
          <button className="mui-outlined" onClick={dismissDialog}>
            Cancel
          </button>
        </DialogActions>
      </Dialog>
    );
  }
  if (
    current.kind === "execute" ||
    current.kind === "defaultApp" ||
    current.kind === "closeWindow" ||
    current.kind === "restoreParents" ||
    current.kind === "closePane" ||
    current.kind === "openMany"
  ) {
    return (
      <Dialog
        id="explorer-default-app"
        scrollable={true}
        open={() => true}
        label={() => current.title}
        width={() => 440}
        onCancel={dismissDialog}
      >
        <DialogBody>
          <h2 className="explorer-modal-title">{current.title}</h2>
          <p className="explorer-modal-line">{current.text}</p>
          {current.kind === "restoreParents"
            ? current.names.map((path) => <p className="explorer-modal-line">{path}</p>)
            : null}
          {current.kind === "execute" && current.note ? (
            <p className="explorer-modal-line">{current.note}</p>
          ) : null}
          {current.kind === "execute" ? (
            <p className="explorer-modal-line">
              {current.launcherLink
                ? "Only open links you trust."
                : "Only run programs you trust. This program can read and change your files."}
            </p>
          ) : null}
        </DialogBody>
        <DialogActions>
          <button className="mui-outlined" autoFocus={true} onClick={dismissDialog}>
            Cancel
          </button>
          <button
            className="mui-filled"
            onClick={() => {
              if (current.kind === "openMany" && current.remoteItems) {
                closeDialog();
                openServerItems(
                  current.remoteItems,
                  true,
                  current.value,
                  current.folderTarget
                );
              } else if (current.kind === "openMany") confirmOpen();
              else if (current.kind === "restoreParents") confirmRestoreParents();
              else if (current.kind === "closeWindow") confirmWindowClose();
              else if (current.kind === "closePane") confirmClosePane();
              else if (current.kind === "execute") confirmRun();
              else confirmDefault();
              focusFiles();
            }}
          >
            {current.kind === "restoreParents"
              ? "Create and Restore"
              : current.kind === "closeWindow"
                ? current.value === "all"
                  ? "Close all windows"
                  : "Close window"
                : current.kind === "closePane"
                  ? "Close tabs"
                  : current.kind === "openMany"
                    ? "Open all"
                    : current.kind === "execute"
                      ? current.launcherLink
                        ? "Open"
                        : "Run"
                      : "Set default"}
          </button>
          <button
            when={current.kind === "execute" && !!current.note}
            title="Open this launcher without asking until its contents change"
            onClick={() => {
              confirmRun(false, true);
              focusFiles();
            }}
          >
            {current.launcherLink ? "Trust and Open" : "Trust and Run"}
          </button>
          <button
            when={
              current.kind === "execute" &&
              !current.note &&
              desktopCapabilities().terminal
            }
            onClick={() => {
              confirmRun(true);
              focusFiles();
            }}
          >
            Run in Terminal
          </button>
        </DialogActions>
      </Dialog>
    );
  }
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
      <ImagePreview />
    </div>
  );
}

function ImagePreview(): Element {
  const image = artwork(imagePreview.value, imageRevision.value, PREVIEW_SIZE, true);
  return (
    <Dialog
      id="explorer-image-preview"
      open={() => imagePreview.value !== ""}
      label={() => imagePreview.value}
      width={() => 780}
      scrollable
      onCancel={() => {
        imagePreview.value = "";
      }}
    >
      <h2>Image preview</h2>
      <div className="explorer-preview-tools">
        <button aria-label="Previous image" onClick={() => stepPreview(-1)}>
          Previous
        </button>
        <button aria-label="Next image" onClick={() => stepPreview(1)}>
          Next
        </button>
        <button
          aria-pressed={previewFit.value}
          onClick={() => {
            previewFit.value = !previewFit.value;
          }}
        >
          Fit
        </button>
        <button
          aria-label="Zoom out"
          onClick={() => {
            previewFit.value = false;
            previewScale.value = Math.max(25, previewScale.value - 25);
          }}
        >
          −
        </button>
        <span>{previewScale.value + "%"}</span>
        <button
          aria-label="Zoom in"
          onClick={() => {
            previewFit.value = false;
            previewScale.value = Math.min(400, previewScale.value + 25);
          }}
        >
          +
        </button>
      </div>
      <DialogBody>
        <p className="explorer-modal-note">{imagePreview.value}</p>
        {image !== undefined && image.image !== undefined ? (
          <img
            className={previewFit.value ? "explorer-image fit" : "explorer-image"}
            src={image.image}
            alt={imagePreview.value}
            style={previewFit.value ? "" : "width:" + previewScale.value + "%;"}
          />
        ) : image !== undefined && image.ready ? (
          <p role="status">{image.error}</p>
        ) : undefined}
      </DialogBody>
      <DialogActions>
        <button
          autoFocus={true}
          onClick={() => {
            imagePreview.value = "";
          }}
        >
          Close
        </button>
      </DialogActions>
    </Dialog>
  );
}

type MenuEntry = {
  id: string;
  label: string;
  disabled?: boolean;
  group?: string;
  description?: string;
  icon?: string;
};

function remoteItems(): MenuEntry[] {
  const tab = currentTab();
  const rows = networkRows(activePane.value, tab, networkListing(tab.cwd));
  const items = selectedLocations(tab, rows);
  const menu: MenuEntry[] = [];
  if (!items.length) {
    menu.push({ id: "newFolder", label: "New folder" });
    menu.push({ id: "newFile", label: "New file" });
    menu.push({ id: "template", label: "Create from template…" });
    menu.push({ id: "paste", label: "Paste", disabled: !canPasteFiles() });
    menu.push({ id: "selectAll", label: "Select all" });
  } else {
    if (
      items.length === 1 ||
      !items.some((item) => !item.link && !item.file && !item.browse)
    )
      menu.push({ id: "open", label: shortcutLabel("Open", "Ctrl+O") });
    if (!items.some((item) => !item.file)) {
      if (desktopCapabilities().choose)
        menu.push({ id: "openWith", label: "Open with…" });
      if (items.length === 1 && desktopCapabilities().choose)
        menu.push({ id: "defaultApp", label: "Set default application…" });
      if (items.length === 1)
        menu.push({ id: "preview", label: shortcutLabel("Preview", "Ctrl+P") });
    }
    if (!items.some((item) => !item.link && (!item.browse || item.file))) {
      menu.push({
        id: "openTab",
        label: items.length === 1 ? "Open in new tab" : "Open in new tabs"
      });
      menu.push({
        id: "openWindow",
        label: items.length === 1 ? "Open in new window" : "Open in new windows",
        disabled: items.some((item) => !canOpenWindow(item.uri))
      });
    }
    if (!items.some((item) => !item.browse || item.file || item.link)) {
      if (items.length === 1)
        menu.push({
          id: "into",
          label: "Paste into folder",
          disabled: !canPasteFiles()
        });
      menu.push({ id: "bookmark", label: "Add bookmark" });
    }
    menu.push({ id: "cut", label: "Cut", disabled: !canCopyFiles() });
    menu.push({ id: "copy", label: "Copy", disabled: !canCopyFiles() });
    menu.push({ id: "duplicate", label: "Duplicate" });
    menu.push({ id: "makeLink", label: shortcutLabel("Make link", "menu.2.makeLink") });
    menu.push({ id: "download", label: shortcutLabel("Download", "Ctrl+Shift+D") });
    if (canEditServerPermissions(items))
      menu.push({
        id: "permissions",
        label: shortcutLabel("Change permissions…", "Ctrl+Shift+E")
      });
    const canTrash = !items.some((item) => !item.canTrash);
    if (canTrash) menu.push({ id: "trash", label: "Move to Trash…" });
    if (!canTrash || showDelete.value)
      menu.push({ id: "delete", label: "Delete permanently…" });
    if (items.length === 1) {
      if (tab.search?.remote) menu.push({ id: "parent", label: "Open Item Location" });
    }
    menu.push({ id: "rename", label: items.length === 1 ? "Rename…" : "Bulk Rename…" });
  }
  menu.push({ id: "properties", label: "Properties" });
  return menu;
}

function contextItems(index: number): MenuEntry[] {
  const tab = currentTab();
  if (index < 0) {
    return [
      { id: "newFolder", label: "New folder" },
      { id: "newFile", label: "New file" },
      {
        id: "template",
        label: "Create from template…",
        disabled: busy.value || isTrash()
      },
      { id: "paste", label: "Paste", disabled: !canPasteFiles() },
      { id: "selectAll", label: "Select all" },
      { id: "reload", label: "Reload" },
      {
        id: "terminal",
        label: "Open Terminal here",
        disabled: !desktopCapabilities().terminal
      },
      { id: "properties", label: "Folder properties" }
    ];
  }
  const entry = tab.entries[index];
  if (entry === undefined) {
    return [];
  }
  return [
    { id: "open", label: "Open" },
    { id: "tab", label: "Open in new tab", disabled: entry.kind !== "dir" },
    {
      id: "into",
      label: "Paste into folder",
      disabled: entry.kind !== "dir" || !canPasteFiles()
    },
    {
      id: "terminal",
      label: shortcutLabel("Open Terminal here", "F4"),
      disabled: entry.kind !== "dir" || !desktopCapabilities().terminal
    },
    { id: "cut", label: "Cut", disabled: !canCopyFiles() },
    { id: "copy", label: "Copy", disabled: !canCopyFiles() },
    { id: "paste", label: "Paste", disabled: !canPasteFiles() },
    {
      id: "duplicate",
      label: shortcutLabel("Duplicate", "menu.2.duplicate"),
      disabled: busy.value || isTrash()
    },
    {
      id: "makeLink",
      label: shortcutLabel("Make link", "menu.2.makeLink"),
      disabled: busy.value || isTrash() || !desktopCapabilities().links
    },
    { id: "rename", label: "Rename" },
    { id: "preview", label: "Preview" },
    { id: "openWith", label: "Open with…", disabled: !canChooseApplication() },
    ...(guestApps && entry.kind === "file" && targets().length === 1
      ? [{ id: "defaultApp", label: "Set default application…" }]
      : []),
    {
      id: "window",
      label: "Open in new window",
      disabled: entry.kind !== "dir" || !desktopCapabilities().newWindow
    },
    {
      id: "delete",
      label: isTrash()
        ? "Restore"
        : shortcutLabel("Move to Trash", "menu.1.moveToTrash"),
      disabled: !hasTrash()
    },
    ...(isRecent()
      ? [
          {
            id: "removeRecent",
            label: shortcutLabel("Remove from Recent", "menu.1.removeRecent")
          }
        ]
      : []),
    {
      id: "permissions",
      label: "Change permissions…",
      disabled: entry.link || isTrash()
    },
    {
      id: "changeGroup",
      label: shortcutLabel("Change group…", "Ctrl+Shift+G"),
      disabled: entry.link || entry.gid === undefined || isTrash()
    },
    { id: "marks", label: "Emblems and highlighting…" },
    { id: "permanent", label: "Delete permanently…" },
    { id: "properties", label: "Properties" }
  ];
}

export function runShortcut(shortcut: string): boolean {
  if (!shortcut) return false;
  const tab = currentTab();
  if (tab.cwd.charAt(0) !== "/") return false;
  for (let i = 0; i < actions.value.length; i++) {
    const action = actions.value[i];
    if (action.shortcut !== shortcut) continue;
    const index = tab.selected.indexOf(true);
    if (!actionMatches(action, actionSelection(index))) return false;
    contextAction("custom-" + i, index);
    return true;
  }
  return false;
}
function contextAction(id: string, index: number): void {
  if (id === "editLauncher") editLauncher(index);
  else if (id === "run") askRun(index);
  else if (id === "sendTo") showExtensions("sendTo");
  else if (id === "extensions")
    showExtensions(index < 0 ? "folderActions" : "fileActions");
  else if (id === "pages") showExtensions("propertyPages");
  else if (id.indexOf("custom-") === 0) {
    runAction(actions.value[Number(id.slice(7))], index);
  } else if (id === "newFolder") {
    newFolderHere();
  } else if (id === "template") {
    chooseTemplate();
  } else if (id === "newFile") {
    newFileHere();
  } else if (id === "paste") {
    pasteHere();
  } else if (id === "selectAll") {
    selectAll();
  } else if (id === "reload") {
    reload();
  } else if (id === "open") {
    activate(index);
  } else if (id === "parent") {
    const tab = currentTab();
    if (tab.entries[index]) openItemLocation(entryPath(tab, tab.entries[index]));
  } else if (id === "into" || id === "tab") {
    const tab = currentTab();
    const entry = tab.entries[index];
    if (entry === undefined || entry.kind !== "dir") return;
    const path = entryPath(tab, entry);
    if (id === "into") pasteHere(path);
    else openSelectedFolders(false);
  } else if (id === "cut") {
    copySelection(true);
  } else if (id === "copy") {
    copySelection(false);
  } else if (id === "duplicate") {
    duplicateSelection();
  } else if (id === "makeLink") {
    makeLink();
  } else if (id === "rename") {
    renameSelected();
  } else if (id === "restoreTo") {
    restoreToFolder();
  } else if (id === "restoreShow") {
    restoreSelected(true);
  } else if (id === "removeRecent") {
    removeFromRecent();
  } else if (id === "delete") {
    if (isTrash()) {
      restoreSelected();
    } else {
      trashSelected();
    }
  } else if (id === "changeGroup") {
    editGroup();
  } else if (id === "permissions") {
    editPermissions();
  } else if (id === "marks") {
    openMarks();
  } else if (id === "permanent") {
    askDelete();
  } else if (id === "preview") {
    previewSelection();
  } else if (id === "defaultApp") {
    openWith(true);
  } else if (id === "openWith") {
    openWith();
  } else if (id === "window") {
    newWindow(true);
  } else if (id === "terminal") {
    openTerminalHere(index);
  } else if (id === "properties") {
    showProperties();
  }
}

function navigationItems(scope: string, index: number): MenuEntry[] {
  if (scope === "tree") {
    const branch = context.value?.branch;
    const path = branch?.path;
    if (!path) return [];
    const items: MenuEntry[] = [
      { id: "open", label: "Open" },
      { id: "new", label: "Open in new tab" },
      { id: "window", label: "Open in new window", disabled: !canOpenWindow(path) },
      { id: "folder", label: "New folder…", disabled: busy.value || insideTrash(path) },
      {
        id: "bookmark",
        label: "Add bookmark",
        disabled: bookmarks.value.indexOf(path) >= 0
      },
      {
        id: "terminal",
        label: "Open Terminal here",
        disabled: !desktopCapabilities().terminal
      }
    ];
    if (path !== "/" && !insideTrash(path)) {
      items.push({ id: "cut", label: "Cut", disabled: !canCopyFiles() });
      items.push({ id: "copy", label: "Copy", disabled: !canCopyFiles() });
    }
    items.push({
      id: "into",
      label: "Paste into folder",
      disabled: !canPasteFiles() || insideTrash(path)
    });
    if (path !== "/" && !insideTrash(path) && branch.revision) {
      items.push({ id: "rename", label: "Rename…", disabled: busy.value });
      if (hasTrash())
        items.push({ id: "trash", label: "Move to Trash…", disabled: busy.value });
    }
    items.push({ id: "properties", label: "Properties" });
    return items;
  }
  if (scope === "devices") return deviceChoices();
  if (scope === "places")
    return sidebarPlaces.map((place, i) => ({
      id: String(i),
      label: (visiblePlaces.value[i] ? "✓ " : "") + place.name
    }));
  if (scope === "place" || scope === "bookmark") {
    const mark = scope === "bookmark";
    const path = mark ? bookmarks.value[index] : sidebarPlaces[index].path;
    const items: MenuEntry[] = [
      { id: "open", label: "Open" },
      { id: "new", label: "Open in new tab" },
      { id: "window", label: "Open in new window", disabled: !canOpenWindow(path) }
    ];
    const local = path.charAt(0) === "/";
    const server = serverAddress(path) && desktopCapabilities().network;
    if (local || server) {
      items.push({ id: "folder", label: "New folder…", disabled: local && busy.value });
      items.push({
        id: "into",
        label: "Paste into folder",
        disabled: !canPasteFiles()
      });
      if (local) {
        if (desktopCapabilities().terminal)
          items.push({ id: "terminal", label: "Open Terminal here" });
        items.push({ id: "properties", label: "Properties" });
      }
    }
    if (path === "trash:///") items.push({ id: "empty", label: "Empty Trash…" });
    if (mark) {
      items.push({ id: "rename", label: "Rename bookmark…" });
      items.push({ id: "up", label: "Move up", disabled: index === 0 });
      items.push({
        id: "down",
        label: "Move down",
        disabled: index === bookmarks.value.length - 1
      });
      items.push({ id: "hide", label: "Hide from sidebar" });
      items.push({ id: "remove", label: "Remove bookmark" });
    } else items.push({ id: "hide", label: "Hide from Places" });
    return items;
  }
  if (scope === "status")
    return statusOptions.map((name, i) => ({
      id: String(i),
      label:
        (statusFields.value[i] ? "✓ " : "") + shortcutLabel(name, "menu.status." + i)
    }));
  if (scope === "tabs")
    return [
      { id: "new", label: "New tab" },
      {
        id: "window",
        label: "Open in new window",
        disabled: !canOpenWindow(currentTab().cwd)
      },
      { id: "detach", label: "Detach tab", disabled: !canDetach() },
      { id: "left", label: "Move tab left", disabled: active.value === 0 },
      {
        id: "right",
        label: "Move tab right",
        disabled: active.value === tabs.value.length - 1
      },
      { id: "other", label: "Move to other pane" },
      { id: "reopen", label: "Reopen closed tab", disabled: !canReopen() },
      { id: "others", label: "Close other tabs", disabled: tabs.value.length < 2 },
      { id: "close", label: "Close tab" }
    ];
  if (scope === "bookmarks")
    return bookmarks.value.map((path) => ({
      id: path,
      label:
        (hiddenBookmarks.value.indexOf(path) < 0 ? "✓ " : "") +
        bookmarkLabel(path, true)
    }));
  const paths = scope === "back" ? currentTab().back : currentTab().forward;
  const items: MenuEntry[] = [];
  for (let i = paths.length - 1; i >= 0; i--)
    items.push({ id: "jump", label: paths[i] });
  return items;
}
function navigationAction(
  scope: string,
  index: number,
  id: string,
  distance: number
): void {
  if (scope === "status") toggleStatusField(Number(id));
  else if (scope === "devices") toggleDevice(id);
  else if (scope === "bookmarks") toggleBookmark(id);
  else if (scope === "places") togglePlace(Number(id));
  else if (scope === "bookmark" || scope === "place") {
    const path = scope === "place" ? sidebarPlaces[index].path : bookmarks.value[index];
    if (id === "open") enterLocation(path);
    else if (id === "new") enterLocation(path, "tab");
    else if (id === "window") openFolderWindow(path);
    else if (
      id === "folder" ||
      id === "into" ||
      id === "terminal" ||
      id === "properties"
    ) {
      if (serverAddress(path)) {
        if (id === "into") pasteHere(path, true);
        else if (id === "folder") remoteName(undefined, false, path);
      } else {
        const folder = inspectFolder(path);
        if (!folder) return;
        if (insideTrash(path) && (id === "folder" || id === "into")) {
          error.value = "Choose a folder outside Trash";
          return;
        }
        if (id === "into") pasteHere(path, false);
        else sidebarFolderAction(id, folder);
      }
      if (dialog.value.kind) return;
    } else if (id === "hide" && scope === "bookmark") toggleBookmark(path);
    else if (id === "hide") togglePlace(index);
    else if (id === "empty") {
      emptyTrash();
      return;
    } else if (id === "rename") {
      openBookmarkRename(index);
      return;
    } else if (id === "remove") removeBookmark(index);
    else moveBookmark(index, id === "up" ? -1 : 1);
  } else if (id === "jump") jumpHistory(scope === "back", distance);
  else if (id === "new") newTab();
  else if (id === "window") newWindow(false);
  else if (id === "detach") detachTab();
  else if (id === "other") moveTabToOtherPane();
  else if (id === "reopen") reopenTab();
  else if (id === "others") closeOtherTabs();
  else if (id === "close") closePaneTab();
  else moveTab(id === "left" ? -1 : 1);
  focusFiles();
}

export function ContextMenuPanel(): Element {
  const state = context.value;
  const index = state === null ? -1 : state.index;
  const scope = state === null ? "files" : state.scope;
  const standard =
    scope === "remote"
      ? remoteItems()
      : scope === "files"
        ? contextItems(index)
        : navigationItems(scope, index);
  const items: MenuEntry[] = [];
  const applications = state?.applications;
  if (applications?.defaults)
    items.push({ id: "open", label: "Open with " + applications.defaults });
  else if (standard.length) items.push(standard[0]);
  const tab = currentTab();
  if (
    scope === "files" &&
    tab.entries[index] &&
    !isTrash() &&
    (tab.searching ||
      isRecent() ||
      parentPath(entryPath(tab, tab.entries[index])) !== tab.cwd)
  )
    items.push({ id: "parent", label: "Open Item Location" });
  if (
    scope === "files" &&
    index >= 0 &&
    currentTab().entries[index] &&
    isLauncher(currentTab().entries[index]) &&
    desktopCapabilities().launcherEditor
  )
    items.push({ id: "editLauncher", label: "Edit Launcher…" });
  if (scope === "files" && canRun(index))
    items.push({ id: "run", label: "Run as program…" });
  if (scope === "files" && index >= 0 && isTrash()) {
    items.push({ id: "restoreShow", label: "Restore and Show" });
    items.push({ id: "restoreTo", label: "Restore to Folder…", disabled: busy.value });
  }
  if (scope === "files" && state !== null && actions.value.length) {
    for (const action of actionMenu(actionSelection(index), "")) items.push(action);
  }
  if (scope === "files" && state !== null && !isTrash()) {
    if (index >= 0) items.push({ id: "sendTo", label: "Send To…" });
    if (desktopCapabilities().extensions) {
      items.push({ id: "extensions", label: "Extension actions…" });
      if (index >= 0) items.push({ id: "pages", label: "Additional properties…" });
    }
  }
  for (let i = 1; i < standard.length; i++) {
    const item = standard[i];
    if (item.id === "permanent" && !showDelete.value && !isTrash() && hasTrash())
      continue;
    if (item.id === "openWith" && applications) {
      for (const app of applications.alternatives)
        items.push({ id: "app-" + app.id, label: "Open with " + app.name });
      item.label = "Open with another application…";
    }
    if (
      item.disabled &&
      (item.id === "tab" || item.id === "into" || item.id === "terminal")
    )
      continue;
    items.push(item);
  }
  const group = state?.actionGroup || "";
  const parentGroup = group.split("/").slice(0, -1).join("/");
  if (group) {
    items.length = 0;
    items.push({ id: "back", label: "‹  " + baseName(group), group: parentGroup });
    for (const action of actionMenu(actionSelection(index), group)) items.push(action);
  }
  const screen = viewport();
  const width = Math.min(252, Math.max(1, screen.width - 12));
  const height = Math.min(10 + 27 * items.length, Math.max(1, screen.height - 12));
  const position = () => ({
    x: Math.max(6, Math.min(state ? state.x : 0, screen.width - width - 6)),
    y: Math.max(6, Math.min(state ? state.y : 0, screen.height - height - 6))
  });
  function changeGroup(path: string): void {
    if (!state) return;
    context.value = { ...state, actionGroup: path };
    focus("explorer-context-item-" + (path ? 1 : 0));
  }
  const body: Element[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const icon = item.icon ? sidebarImage(item.icon, 16) : undefined;
    body.push(
      <button
        id={"explorer-context-item-" + i}
        title={item.description || ""}
        autoFocus={i === 0}
        disabled={item.disabled === true}
        role="menuitem"
        className="explorer-menu-item"
        onKeyDown={(event) => {
          if (group && event.key === "ArrowLeft") {
            changeGroup(parentGroup);
            return true;
          }
          if (item.group && item.id === "submenu" && event.key === "ArrowRight") {
            changeGroup(item.group);
            return true;
          }
          const next = menuTarget(event.key, items, i);
          if (next < 0) return false;
          focus("explorer-context-item-" + next);
          return true;
        }}
        onClick={() => {
          if (item.group !== undefined) {
            changeGroup(item.group);
            return;
          }
          closeContextMenu();
          if (applications && item.id.indexOf("app-") === 0) {
            if (applications.remote)
              openServerItems([applications.remote], false, item.id.slice(4));
            else openWithApplication(applications.path, item.id.slice(4));
            return;
          }
          if (scope === "tree" && state?.branch?.path) {
            if (item.id === "into") pasteHere(state.branch.path);
            else sidebarFolderAction(item.id, state.branch);
            if (!dialog.value.kind) focusFiles();
            return;
          }
          if (scope === "remote" && remoteCommand(activePane.value, item.id)) return;
          if (scope === "files" || scope === "remote") contextAction(item.id, index);
          else navigationAction(scope, index, item.id, i + 1);
        }}
      >
        {icon !== undefined ? (
          <img className="explorer-action-icon" src={icon} alt="" />
        ) : null}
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
      width={width}
      className="explorer-menu"
    >
      <div
        className="explorer-context-list"
        style={"width:" + width + "px;max-height:" + height + "px;"}
        role="menu"
        aria-label={scope === "files" ? "File actions" : "Navigation"}
      >
        {body}
      </div>
    </Popover>
  );
}
