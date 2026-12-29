import { bounds, focus, signal, viewport } from "ziran";
import type { Element } from "ziran";
import type { MenuItem } from "ziran/mui/menu";
import { Popover } from "ziran/ui/popover";
import { menuIndex, setMenuIndex } from "./store";
import { menuAccess, menuTarget } from "./menu-navigation";

export const applicationMenu = 7;
export const viewSwitcher = 8;
const groups = ["File", "Edit", "View", "Go", "Bookmarks", "Help"].map((label) => ({
  label,
  accessKey: label.charAt(0),
  disabled: false
}));
const expanded = signal(0);
const groupId = "explorer-category-";
const commandId = "explorer-command-";

function menuLabel(item: { label: string; accessKey?: string }): Element {
  const text = item.label;
  const pos = item.accessKey ? text.indexOf(item.accessKey) : -1;
  if (pos < 0) return <span>{text}</span>;
  return (
    <span>
      {text.slice(0, pos)}
      <span className="mui-access-key">{text.charAt(pos)}</span>
      {text.slice(pos + 1)}
    </span>
  );
}

export function openApplicationMenu(): void {
  expanded.value = 0;
  setMenuIndex(applicationMenu);
  focus(groupId + 1);
}

// The menu can be opened by its own shortcut with both bars hidden.
export function ApplicationMenu(props: {
  items: (index: number) => MenuItem[];
  select: (command: string) => boolean;
}): Element {
  const screen = viewport();
  const button = bounds("explorer-menu-button");
  const y = button ? button.y + button.height : 4;
  const height = Math.max(1, screen.height - y - 8);
  const group = expanded.value;
  const narrow = screen.width < 490;
  // Keep the category list under the pointer as its commands appear.
  const fullWidth = Math.min(screen.width - 8, narrow ? 350 : 514);
  const width = group ? fullWidth : Math.min(fullWidth, 138);
  const anchor = button ? button.x : 4;
  const left =
    !narrow &&
    !!button &&
    anchor > screen.width / 2 &&
    anchor + fullWidth > screen.width - 4;
  const x =
    left && button
      ? Math.min(screen.width - 4, Math.max(fullWidth + 4, anchor + button.width)) -
        width
      : Math.max(4, Math.min(anchor, screen.width - (narrow ? width : fullWidth) - 4));
  const limit = "max-height:" + height + "px;";
  function back(): void {
    expanded.value = 0;
    focus(groupId + group);
  }
  function enter(index: number): void {
    expanded.value = index;
    const first = menuTarget("Home", props.items(index), -1);
    if (first >= 0) focus(commandId + first);
  }
  const categories: Element[] = [];
  for (let i = 0; i < groups.length; i++) {
    const index = i + 1;
    categories.push(
      <button
        id={groupId + index}
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={group === index}
        className={group === index ? "explorer-menu-item active" : "explorer-menu-item"}
        onPointerMove={() => {
          if (!narrow && group !== index) {
            expanded.value = index;
            focus(groupId + index);
          }
        }}
        onClick={() => enter(index)}
        onKeyDown={(event) => {
          const key = event.key;
          const match = event.ctrlKey ? -1 : menuAccess(key, groups);
          if (match >= 0) enter(match + 1);
          else if (key === "ArrowRight") enter(index);
          else if (key === "ArrowLeft") expanded.value = 0;
          else {
            const next = menuTarget(key, groups, i);
            if (next < 0) return false;
            expanded.value = 0;
            focus(groupId + (next + 1));
          }
          return true;
        }}
      >
        {left ? "‹ " : ""}
        <span style="flex:1;text-align:left">{menuLabel(groups[i])}</span>
        {left ? "" : "›"}
      </button>
    );
  }
  const commands: Element[] = [];
  const items = group ? props.items(group) : [];
  function select(item: MenuItem): void {
    setMenuIndex(0);
    props.select("menu." + group + "." + item.id);
  }
  if (group && narrow)
    commands.push(
      <button className="explorer-menu-item" onClick={back}>
        ‹ {groups[group - 1].label}
      </button>
    );
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.kind === "separator") {
      commands.push(<div role="separator" className="explorer-command-divider" />);
      continue;
    }
    commands.push(
      <button
        id={commandId + i}
        role={
          item.kind === "radio"
            ? "menuitemradio"
            : item.checked === undefined
              ? "menuitem"
              : "menuitemcheckbox"
        }
        aria-checked={item.checked}
        disabled={item.disabled === true}
        className="explorer-menu-item"
        onClick={() => select(item)}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") {
            back();
            return true;
          }
          const match = event.ctrlKey ? -1 : menuAccess(event.key, items);
          if (match >= 0) {
            select(items[match]);
            return true;
          }
          const next = menuTarget(event.key, items, i);
          if (next < 0) return false;
          focus(commandId + next);
          return true;
        }}
      >
        <span style="flex:1;text-align:left">
          {item.checked ? "✓ " : ""}
          {menuLabel(item)}
        </span>
      </button>
    );
  }
  const categoryList = (
    <div
      role="menu"
      aria-label="Application menu"
      className="explorer-context-list"
      when={!group || !narrow}
      style={limit + "width:138px;"}
    >
      {categories}
    </div>
  );
  const commandList = (
    <div
      role="menu"
      aria-label={group ? groups[group - 1].label : ""}
      className="explorer-context-list"
      when={group > 0}
      style={limit + "flex:1;"}
    >
      {commands}
    </div>
  );
  return (
    <Popover
      id="explorer-application-menu"
      position={() => ({ x, y })}
      open={() => menuIndex.value === applicationMenu}
      onClose={() => setMenuIndex(0)}
      width={width}
    >
      <div className="explorer-application-groups">
        {left ? commandList : categoryList}
        {left ? categoryList : commandList}
      </div>
    </Popover>
  );
}
