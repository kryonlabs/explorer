import { windowIcon } from "./src/artwork";
import { initialWindow } from "./src/geometry";
import { explorerTitle, mayCloseWindow } from "./src/windows";
import { App } from "./src/app";
import "./explorer.css";

export default (
  <window
    title={explorerTitle()}
    windowIcon={windowIcon()}
    onCloseRequest={mayCloseWindow}
    maximized={initialWindow.maximized === true}
    w={initialWindow.width}
    h={initialWindow.height}
  >
    {App()}
  </window>
);
