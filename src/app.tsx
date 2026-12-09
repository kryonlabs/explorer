import { focus } from "ziran";
import type { Element, WheelEvent } from "ziran";
import "ziran/mui/palette.css";
import "ziran/mui/foundation.css";
import "ziran/mui/typography.css";
import "ziran/mui/controls.css";
import "ziran/mui/selection.css";
import "ziran/mui/surfaces.css";
import "ziran/mui/navigation.css";
import "ziran/mui/platform.css";
import { systemTheme } from "ziran/mui/system";
import { ContextMenuPanel, Dialogs } from "./dialogs";
import { handleKey } from "./keys";
import { changeZoom, reload } from "./store";
import { FileView, MenuBar, SideBar, StatusBar, TabStrip, ToolBar } from "./views";

// Screen composition: chrome (menubar, toolbar, tab strip), the places
// sidebar beside the file view and the status bar are laid out in one flex
// column; dialogs and the context menu overlay above the view. Keyboard
// dispatch happens on the root so shortcuts work wherever focus sits. The
// root also carries the Material scope class the shared styles expect.

const appearance = systemTheme();

let booted = false;

function boot(): boolean {
  if (booted) {
    return false;
  }
  booted = true;
  reload();
  focus("explorer-view");
  return true;
}

function frame(time: number): boolean {
  const themeChanged = appearance.frame(time);
  return themeChanged || boot();
}

function wheelZoom(event: WheelEvent): boolean {
  if (!event.ctrlKey) {
    return false;
  }
  changeZoom(event.deltaY < 0 ? 1 : -1);
  return true;
}

export function App(): Element {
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
      <MenuBar />
      <ToolBar />
      <TabStrip />
      <div className="explorer-body">
        <SideBar />
        <FileView />
      </div>
      <StatusBar />
      <Dialogs />
      <ContextMenuPanel />
    </div>
  );
}
