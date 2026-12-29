import { activeOwner } from "./shortcuts";
import { signal } from "ziran";
import type { Element } from "ziran";
import { Dialog, DialogBody, DialogActions } from "ziran/ui/dialog";
import { desktopCapabilities } from "ziran/desktop/desktop";
import {
  actions,
  actionShortcut,
  actionProblem,
  actionTypes,
  saveActions
} from "./actions";
import type { Action } from "./actions";

function blank(): Action {
  return {
    name: "",
    command: "",
    patterns: "*",
    types: "Folder Image Audio Video Text Other",
    range: ""
  };
}
export const managing = signal(false);
const editing = signal(-1);
const draft = signal(blank());
const problem = signal("");
export function manage(): void {
  editing.value = -1;
  managing.value = true;
}
function edit(i: number): void {
  draft.value = actions.value[i] || blank();
  problem.value = "";
  editing.value = i;
}
function save(): void {
  const owner = activeOwner(draft.value.shortcut || "");
  problem.value = owner
    ? "Shortcut already assigned to " + owner
    : actionProblem(draft.value);
  if (problem.value) return;
  const list = actions.value.map((a) => a);
  for (let i = 0; i < list.length; i++)
    if (
      i !== editing.value &&
      draft.value.shortcut &&
      list[i].shortcut === draft.value.shortcut
    ) {
      problem.value = "Shortcut already assigned to " + list[i].name;
      return;
    }
  list[editing.value] = draft.value;
  saveActions(list);
  managing.value = true;
  editing.value = -1;
}
function toggle(type: string): void {
  const old = draft.value.types;
  let types = "";
  for (let i = 0; i < actionTypes.length; i++) {
    const t = actionTypes[i];
    if (old.indexOf(t) >= 0 !== (type === t)) types += t + " ";
  }
  draft.value = { ...draft.value, types };
}
export function ActionManager(props: { close: () => void }): Element {
  const a = draft.value;
  const list = actions.value;
  const rows: Element[] = [];
  for (let i = 0; i < list.length; i++)
    rows.push(
      <div className="explorer-dialog-actions">
        <button onClick={() => edit(i)}>
          {(list[i].submenu ? list[i].submenu + " / " : "") +
            list[i].name +
            (list[i].shortcut ? "  " + list[i].shortcut : "")}
        </button>
        <button
          disabled={i === 0}
          onClick={() => {
            const next = list.map((item) => item);
            next[i] = list[i - 1];
            next[i - 1] = list[i];
            saveActions(next);
          }}
        >
          Move up
        </button>
        <button onClick={() => saveActions(list.filter((_, j) => j !== i))}>
          Remove
        </button>
      </div>
    );
  const types: Element[] = [];
  for (let i = 0; i < actionTypes.length; i++) {
    const t = actionTypes[i];
    const selected = a.types.indexOf(t) >= 0;
    types.push(
      <button aria-pressed={selected} onClick={() => toggle(t)}>
        {(selected ? "✓ " : "") + t}
      </button>
    );
  }
  function cancel(): void {
    if (editing.value >= 0) editing.value = -1;
    else props.close();
  }
  return (
    <Dialog
      id="explorer-actions"
      open={() => managing.value}
      label={() => "Custom actions"}
      width={() => 620}
      onCancel={cancel}
      scrollable={true}
    >
      <DialogBody>
        <h2 className="explorer-modal-title">Custom actions</h2>
        <p when={!desktopCapabilities().actions}>
          Launching commands requires a desktop with full filesystem access.
        </p>
        <div when={editing.value < 0}>
          <p>
            Select an action to edit its command and when it appears in the context
            menu.
          </p>
          {rows}
          <button onClick={() => edit(list.length)}>Add action</button>
        </div>
        <div when={editing.value >= 0}>
          <div className="explorer-action-options">
            <div>
              <p>Name</p>
              <input
                aria-label="Action name"
                value={a.name}
                onInput={(name) => {
                  draft.value = { ...draft.value, name };
                }}
              />
            </div>
            <div>
              <p>Submenu</p>
              <input
                aria-label="Submenu"
                placeholder="Tools/Images"
                value={a.submenu || ""}
                onInput={(submenu) => {
                  draft.value = { ...draft.value, submenu };
                }}
              />
            </div>
          </div>
          <p>Command</p>
          <input
            aria-label="Command"
            style="width:100%;box-sizing:border-box;"
            value={a.command}
            onInput={(command) => {
              draft.value = { ...draft.value, command };
            }}
          />
          <p className="explorer-modal-line">
            %f path · %n name · %d parent folder · %% literal percent
          </p>
          <p className="explorer-modal-line">
            Multiple selection requires %F, %N or %D as a separate argument.
          </p>
          <div className="explorer-action-options">
            <div>
              <p>Patterns (*.png;*.jpg)</p>
              <input
                aria-label="File patterns"
                value={a.patterns}
                onInput={(patterns) => {
                  draft.value = { ...draft.value, patterns };
                }}
              />
            </div>
            <div>
              <p>Theme icon</p>
              <input
                aria-label="Theme icon"
                placeholder="document-open"
                value={a.icon || ""}
                onInput={(icon) => {
                  draft.value = { ...draft.value, icon };
                }}
              />
            </div>
            <div>
              <p>Description</p>
              <input
                aria-label="Action description"
                value={a.description || ""}
                onInput={(description) => {
                  draft.value = { ...draft.value, description };
                }}
              />
            </div>
          </div>
          <div className="explorer-action-options">
            <div>
              <p>Selection count (1, 2-5 or 3-)</p>
              <input
                aria-label="Selection count"
                value={a.range}
                onInput={(range) => {
                  draft.value = { ...draft.value, range };
                }}
              />
            </div>
            <div>
              <p>Shortcut (Ctrl+Shift or Ctrl+Alt)</p>
              <input
                aria-label="Action shortcut"
                value={a.shortcut || ""}
                placeholder="Press keys, Delete to clear"
                onKeyDown={(event) => {
                  const key = event.key;
                  if (key === "Escape" || key === "Tab") return false;
                  if (key === "Control" || key === "Alt" || key === "Shift")
                    return true;
                  const shortcut = actionShortcut(
                    event.ctrlKey,
                    event.altKey,
                    event.shiftKey,
                    key
                  );
                  if (shortcut || key === "Delete" || key === "Backspace") {
                    draft.value = { ...draft.value, shortcut };
                    problem.value = "";
                  } else
                    problem.value =
                      "Choose an unused Ctrl+Shift or Ctrl+Alt letter or digit.";
                  return true;
                }}
              />
            </div>
          </div>
          <div className="explorer-dialog-actions">{types}</div>
          <p>{problem.value}</p>
        </div>
      </DialogBody>
      <DialogActions>
        <button
          when={editing.value >= 0}
          aria-pressed={!!a.startup}
          title="Request launch feedback for a graphical application"
          onClick={() => {
            draft.value = { ...draft.value, startup: !draft.value.startup };
          }}
        >
          {a.startup ? "✓ " : ""}Startup notification
        </button>
        <button onClick={cancel}>{editing.value < 0 ? "Close" : "Cancel"}</button>
        <button when={editing.value >= 0} onClick={save}>
          Save
        </button>
      </DialogActions>
    </Dialog>
  );
}
