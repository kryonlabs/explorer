import { runsAsRoot } from "./capabilities";
import { ApplicationMenu, applicationMenu } from "./application-menu";
import { repeatedClick, resetClick } from "./click";
import { expirePrefix } from "./typeahead";
import { sleeping } from "./resident";
import { clientFrame, loadFrame, windowControl } from "./geometry";
import { explorerTitle, closeWindows as closeFrame } from "./windows";
import { clearCounts } from "./folder-counts";
import { displayedWidth, sidebarMaximum, sidebarWidth, saveSidebar } from "./geometry";
import { sidebarVisible } from "./store";
import { tickPicker } from "./bulk-picker";
import { tickWindows } from "./windows";
import { tickTree } from "./tree";
import { saveSession } from "./session";
import { visibleServerItems } from "./network-view";
import { tickNetwork } from "./network";
import { startExplorer, tickStartup, tickManager } from "./startup";
import { MarksDialog } from "./marks";
import {
  embeddedPreview,
  loadPreview,
  PreviewPane,
  previewVisible
} from "./preview-pane";
import { tickExtensions } from "./extensions";
import { BulkRenamer } from "./bulk";
import { tickDevices } from "./devices";
import { bounds, focus, viewport } from "ziran";
import type { Element, WheelEvent } from "ziran";
import "ziran/mui/palette.css";
import "ziran/mui/foundation.css";
import "ziran/mui/typography.css";
import "ziran/mui/controls.css";
import "ziran/mui/selection.css";
import "ziran/mui/surfaces.css";
import "ziran/mui/navigation.css";
import { systemTheme } from "ziran/mui/system";
import { ContextMenuPanel, Dialogs } from "./dialogs";
import { handleKey } from "./keys";
import {
  currentTab,
  menuIndex,
  changeZoom,
  tickFilesystem,
  dialog,
  goBack,
  goForward
} from "./store";
import {
  activePane,
  focusFiles,
  activatePane,
  paneTab,
  split,
  splitRatio,
  tickPanes
} from "./navigation";
import { tickFileList } from "./file-list";
import { tickArtwork } from "./artwork";
import { tickDrops } from "./drag";
import {
  loadPreferences,
  Preferences,
  tickPreferences,
  preferencesOpen,
  stackPanes,
  saveSplitRatio,
  wheelHistory,
  wheelZoomEnabled
} from "./preferences";
import {
  FileView,
  MenuBar,
  menuItems,
  runMenuShortcut,
  SideBar,
  StatusBar,
  TabStrip,
  ToolBar,
  TrashActions
} from "./views";

// Screen composition: chrome (menubar, toolbar, tab strip), the places
// sidebar beside the file view and the status bar are laid out in one flex
// column; dialogs and the context menu overlay above the view. Keyboard
// dispatch happens on the root so shortcuts work wherever focus sits. The
// root also carries the Material scope class the shared styles expect.

const appearance = systemTheme();

let booted = false;
let closing = false;
let focusRestoredPane = false;

function boot(): boolean {
  if (booted) {
    return false;
  }
  booted = true;
  loadPreferences();
  loadFrame();
  loadPreview();
  if (!startExplorer()) {
    closing = true;
    return false;
  }
  // A restored right pane isn't mounted until the first frame has rendered.
  focusRestoredPane = split.value && activePane.value === 1;
  if (!focusRestoredPane) focus("explorer-files-" + activePane.value);
  return true;
}

function frame(time: number): boolean {
  const themeChanged = appearance.frame(time);
  const started = boot();
  if (closing) return false;
  if (!started && focusRestoredPane) {
    focusRestoredPane = false;
    if (!dialog.value.kind && !preferencesOpen.value) focusFiles();
  }
  if (sleeping()) return tickWindows(time) || tickManager(time);
  saveSession(time);
  if (tickWindows(time)) return true;
  const pickerChanged = tickPicker(time);
  const preferencesChanged = tickPreferences();
  const filesystemChanged = tickFilesystem(time);
  const selected = tickStartup();
  const requested = tickManager(time);
  tickExtensions(time);
  const networkChanged = tickNetwork(
    split.value ? paneTab(1 - activePane.value).cwd : "",
    previewVisible.value,
    activePane.value,
    visibleServerItems()
  );
  const beforeMount = currentTab();
  const devicesChanged = tickDevices(time);
  if (
    devicesChanged &&
    (beforeMount.cwd !== currentTab().cwd || beforeMount.id !== currentTab().id) &&
    !dialog.value.kind &&
    !preferencesOpen.value
  )
    focusFiles();
  const panesChanged = tickPanes(time);
  const treeChanged = tickTree(time);
  const expired = expirePrefix();
  const resized = tickFileList(0);
  if (!split.value) clearCounts(1);
  const secondResized = split.value && tickFileList(1);
  const artworkChanged = tickArtwork();
  const dropsChanged = tickDrops();
  return (
    themeChanged ||
    started ||
    pickerChanged ||
    preferencesChanged ||
    requested ||
    selected ||
    filesystemChanged ||
    networkChanged ||
    devicesChanged ||
    panesChanged ||
    treeChanged ||
    expired ||
    resized ||
    secondResized ||
    artworkChanged ||
    dropsChanged
  );
}

let sidebarStart = -1;
function SidebarDivider(): Element {
  return (
    <div
      when={sidebarVisible.value && viewport().width > 650}
      className="explorer-sidebar-divider"
      role="separator"
      aria-label="Resize sidebar"
      aria-orientation="vertical"
      aria-valuenow={displayedWidth()}
      aria-valuemin={112}
      aria-valuemax={sidebarMaximum()}
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0) return false;
        sidebarStart = sidebarWidth.value;
        return true;
      }}
      onPointerMove={(event) => {
        if (sidebarStart < 0) return false;
        sidebarWidth.value = Math.max(
          112,
          Math.min(sidebarMaximum(), Math.round(event.clientX + 3))
        );
        return true;
      }}
      onPointerCancel={() => {
        if (sidebarStart >= 0) sidebarWidth.value = sidebarStart;
        sidebarStart = -1;
      }}
      onPointerUp={() => {
        if (sidebarStart >= 0) saveSidebar();
        sidebarStart = -1;
      }}
      onKeyDown={(event) => {
        if (event.key === "Home") sidebarWidth.value = 170;
        else if (event.key === "ArrowLeft" || event.key === "ArrowRight")
          sidebarWidth.value = Math.min(
            sidebarMaximum(),
            Math.max(112, displayedWidth() + (event.key === "ArrowLeft" ? -10 : 10))
          );
        else return false;
        saveSidebar();
        return true;
      }}
    />
  );
}
let splitStart = -1;
let pressPosition = 0;
let movedSplit = false;

function horizontalSplit(): boolean {
  return stackPanes.value || viewport().width <= 650;
}

function Splitter(): Element {
  return (
    <div
      className="explorer-splitter"
      role="separator"
      aria-label="Resize panes"
      aria-orientation={horizontalSplit() ? "horizontal" : "vertical"}
      title="Double-click or press Home to make panes equal"
      aria-valuenow={splitRatio.value}
      aria-valuemin={25}
      aria-valuemax={75}
      tabIndex={0}
      onPointerDown={(event) => {
        if (event.button !== 0) return false;
        splitStart = splitRatio.value;
        pressPosition = horizontalSplit() ? event.clientY : event.clientX;
        movedSplit = false;
        return true;
      }}
      onPointerUp={(event) => {
        if (splitStart < 0 || event.button !== 0) return false;
        splitStart = -1;
        if (movedSplit) resetClick();
        else if (repeatedClick(currentTab().id, -1, "splitter", event))
          splitRatio.value = 50;
        else return true;
        saveSplitRatio();
        return true;
      }}
      onPointerCancel={() => {
        if (splitStart >= 0) splitRatio.value = splitStart;
        splitStart = -1;
        resetClick();
      }}
      onPointerMove={(event) => {
        if (splitStart < 0) return false;
        const horizontal = horizontalSplit();
        const position = horizontal ? event.clientY : event.clientX;
        if (!movedSplit && Math.abs(position - pressPosition) < 3) return true;
        movedSplit = true;
        const box = bounds("explorer-panes");
        if (box !== undefined) {
          const value = horizontal
            ? (position - box.y) / box.height
            : (position - box.x) / box.width;
          splitRatio.value = Math.max(25, Math.min(75, Math.floor(value * 100)));
        }
        return true;
      }}
      onKeyDown={(event) => {
        if (event.key === "Home") {
          splitRatio.value = 50;
          saveSplitRatio();
          return true;
        }
        if (
          event.key === "ArrowLeft" ||
          event.key === "ArrowUp" ||
          event.key === "ArrowRight" ||
          event.key === "ArrowDown"
        ) {
          splitRatio.value = Math.max(
            25,
            Math.min(
              75,
              splitRatio.value +
                (event.key === "ArrowLeft" || event.key === "ArrowUp" ? -5 : 5)
            )
          );
          saveSplitRatio();
          return true;
        }
        return false;
      }}
    />
  );
}

const rootWarning = runsAsRoot();

function Pane(props: { index: number }): Element {
  const percentage = props.index === 0 ? splitRatio.value : 100 - splitRatio.value;
  return (
    <div
      className={
        split.value && activePane.value === props.index
          ? "explorer-pane active"
          : "explorer-pane"
      }
      style={split.value ? "flex-basis:" + percentage + "%;" : "flex-basis:100%;"}
      aria-label={"Pane " + (props.index + 1)}
      onPointerDown={() => {
        activatePane(props.index);
        // Let the pressed tab or file keep pointer capture until release.
        return false;
      }}
    >
      <TabStrip pane={props.index} />
      <FileView pane={props.index} />
      <TrashActions pane={props.index} />
    </div>
  );
}

let lastWheel = 0;
function wheelZoom(event: WheelEvent): boolean {
  if (dialog.value.kind || preferencesOpen.value) return false;
  if (
    wheelHistory.value &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    Math.abs(event.deltaX) > Math.abs(event.deltaY)
  ) {
    const now = Date.now();
    if (now - lastWheel > 250) {
      if (event.deltaX < 0) goBack();
      else goForward();
    }
    lastWheel = now;
    return true;
  }
  if (!event.ctrlKey || !event.deltaY || !wheelZoomEnabled.value) {
    return false;
  }
  changeZoom(event.deltaY < 0 ? 1 : -1);
  return true;
}

export function App(): Element {
  const embedded =
    previewVisible.value &&
    embeddedPreview.value &&
    sidebarVisible.value &&
    viewport().width > 650;
  return (
    <div
      id="explorer-view"
      className={appearance.className() + " explorer"}
      style={appearance.style()}
      tabIndex={-1}
      onFrame={frame}
      onKeyDown={handleKey}
      onWheel={wheelZoom}
    >
      <div className="explorer-titlebar" when={clientFrame.value}>
        <div
          className="explorer-title"
          onPointerDown={(event) => event.button === 0 && windowControl("move")}
        >
          {explorerTitle()}
        </div>
        <button
          aria-label="Minimize"
          title="Minimize"
          onClick={() => {
            windowControl("minimize");
          }}
        >
          −
        </button>
        <button
          aria-label={viewport().maximized ? "Restore" : "Maximize"}
          title={viewport().maximized ? "Restore" : "Maximize"}
          onClick={() => {
            windowControl("toggleMaximize");
          }}
        >
          {viewport().maximized ? "❐" : "□"}
        </button>
        <button
          aria-label="Close window"
          title="Close window"
          onClick={() => closeFrame(false)}
        >
          ×
        </button>
      </div>
      <MenuBar />
      {rootWarning ? (
        <p className="explorer-root-warning" role="alert">
          Warning: you are using the root account. You may harm your system.
        </p>
      ) : null}
      <ToolBar />
      <div className="explorer-body">
        {embedded ? (
          <div
            className="explorer-sidebar-stack"
            style={"width:" + (displayedWidth() - 6) + "px"}
          >
            <SideBar />
            <PreviewPane />
          </div>
        ) : (
          <SideBar />
        )}
        <SidebarDivider />
        <div
          id="explorer-panes"
          className={stackPanes.value ? "explorer-panes stacked" : "explorer-panes"}
        >
          <Pane index={0} />
          {split.value ? <Splitter /> : <div when={false} />}
          {split.value ? <Pane index={1} /> : <div when={false} />}
        </div>
        {embedded ? null : <PreviewPane />}
      </div>
      <StatusBar />
      <div
        when={clientFrame.value && !viewport().maximized}
        className="explorer-resize"
        title="Resize window"
        onPointerDown={(event) => event.button === 0 && windowControl("resize")}
      >
        ◢
      </div>
      <Dialogs />
      <Preferences />
      <BulkRenamer />
      <MarksDialog />
      <ContextMenuPanel />
      {menuIndex.value === applicationMenu ? (
        <ApplicationMenu items={menuItems} select={runMenuShortcut} />
      ) : null}
    </div>
  );
}
