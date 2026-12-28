import { signal } from "ziran";
import type { Element } from "ziran";
import { Dialog, DialogBody, DialogActions } from "ziran/ui/dialog";
import { changeTool, saveToolbar, toolbar, toolbarDefaults } from "./toolbar";
import "./toolbar.css";

export const toolbarEditing = signal(false);
const draft = signal(toolbarDefaults());
export function editToolbar(): void {
  draft.value = toolbar.value;
  toolbarEditing.value = true;
}
export function ToolbarEditor(props: { close: () => void }): Element {
  const rows: Element[] = [];
  const order = draft.value;
  for (let i = 0; i < order.length; i++) {
    const tool = order[i];
    rows.push(
      <div className="explorer-tool-row">
        <button
          className="explorer-tool-toggle"
          aria-pressed={tool.visible}
          disabled={tool.id === "Location"}
          onClick={() => {
            draft.value = changeTool(order, i, 0);
          }}
        >
          {(tool.visible ? "✓ " : "○ ") + tool.id}
        </button>
        <button
          aria-label={"Move " + tool.id + " up"}
          disabled={i === 0}
          onClick={() => {
            draft.value = changeTool(order, i, -1);
          }}
        >
          ↑
        </button>
        <button
          aria-label={"Move " + tool.id + " down"}
          disabled={i === order.length - 1}
          onClick={() => {
            draft.value = changeTool(order, i, 1);
          }}
        >
          ↓
        </button>
      </div>
    );
  }
  return (
    <Dialog
      id="explorer-edit-toolbar"
      open={() => toolbarEditing.value}
      label={() => "Configure toolbar"}
      width={() => 440}
      scrollable={true}
      onCancel={props.close}
    >
      <DialogBody>
        <h2 className="explorer-modal-title">Configure toolbar</h2>
        <p className="explorer-modal-note">
          Choose buttons and arrange them from left to right.
        </p>
        {rows}
      </DialogBody>
      <DialogActions>
        <button
          onClick={() => {
            draft.value = toolbarDefaults();
          }}
        >
          Reset
        </button>
        <button onClick={props.close}>Cancel</button>
        <button
          onClick={() => {
            saveToolbar(draft.value);
            props.close();
          }}
        >
          Save
        </button>
      </DialogActions>
    </Dialog>
  );
}
