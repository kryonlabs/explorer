import { signal } from "ziran";
import type { Element, KeyEvent } from "ziran";
import { Dialog, DialogBody, DialogActions } from "ziran/ui/dialog";
import { actions } from "./actions";
import {
  withoutConflicts,
  allowed,
  chord,
  shortcutCommands,
  draftBindings,
  displayBinding,
  shortcutOwner
} from "./shortcuts";
import { assigned, saveBindings } from "./bindings";
import type { Bindings } from "./bindings";
export const editingShortcuts = signal(false);
const draft = signal<Bindings>({});
const message = signal("");
const filter = signal("");
// A search by the previous key must not remove the input during assignment.
const lastEdited = signal("");
export function beginShortcuts(): void {
  filter.value = "";
  lastEdited.value = "";
  draft.value = draftBindings();
  message.value = "";
  editingShortcuts.value = true;
}
function assign(id: string, event: KeyEvent): boolean {
  const key = event.key;
  if (key === "Escape" || (key === "Tab" && !event.ctrlKey)) return false;
  if (["Control", "Alt", "Shift", "Meta"].indexOf(key) >= 0) return true;
  const value =
    (key === "Delete" && !event.shiftKey) || key === "Backspace" ? "" : chord(event);
  if (!allowed(value)) {
    message.value =
      "Use a function key, Ctrl or Alt with a letter, or Ctrl with a digit.";
    return true;
  }
  if (value && assigned(draft.value, id) !== value) {
    let owner = shortcutOwner(draft.value, value);
    for (const action of actions.value)
      if (action.shortcut === value) owner = action.name;
    if (owner) {
      message.value = displayBinding(value) + " is assigned to " + owner;
      return true;
    }
  }
  message.value = "";
  lastEdited.value = id;
  draft.value = { ...draft.value, [id]: value };
  return true;
}
export function ShortcutEditor(props: { close: () => void }): Element {
  const rows: Element[] = [];
  const commands = shortcutCommands();
  const query = filter.value.trim().toLowerCase();
  for (let i = 0; i < commands.length; i++) {
    const id = commands[i][0];
    const name = commands[i][1];
    if (
      query &&
      id !== lastEdited.value &&
      !(name + " " + displayBinding(assigned(draft.value, id)))
        .toLowerCase()
        .includes(query)
    )
      continue;
    rows.push(
      <div className="explorer-tool-row">
        <p style="flex:1">{name}</p>
        <input
          id={"binding-" + i}
          style="width:190px"
          aria-label={name}
          value={displayBinding(assigned(draft.value, id))}
          placeholder="Unassigned"
          onKeyDown={(event) => assign(id, event)}
        />
      </div>
    );
  }
  return (
    <Dialog
      id="explorer-shortcuts"
      open={() => editingShortcuts.value}
      label={() => "Keyboard shortcuts"}
      width={() => 510}
      scrollable={true}
      onCancel={props.close}
    >
      <DialogBody>
        <h2 className="explorer-modal-title">Keyboard shortcuts</h2>
        <p>Press a new shortcut in a field or Delete to clear it.</p>
        <input
          id="shortcut-filter"
          aria-label="Filter shortcuts"
          placeholder="Filter by action or key"
          value={filter.value}
          onInput={(value) => {
            lastEdited.value = "";
            filter.value = value;
          }}
        />
        <p when={rows.length === 0}>No matching shortcuts</p>
        {rows}
      </DialogBody>
      <DialogActions>
        <p when={!!message.value} style="flex:1">
          {message.value}
        </p>
        <button
          onClick={() => {
            lastEdited.value = "";
            draft.value = withoutConflicts({}, actions.value);
            message.value = "";
          }}
        >
          Reset
        </button>
        <button onClick={props.close}>Cancel</button>
        <button
          onClick={() => {
            saveBindings(draft.value);
            props.close();
          }}
        >
          Save
        </button>
      </DialogActions>
    </Dialog>
  );
}
