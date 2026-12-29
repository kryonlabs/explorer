import { initialWindow } from "./src/geometry";
import { explorerTitle, mayCloseWindow } from "./src/windows";
import { App } from "./src/app";
import "./explorer.css";

export default (
  <window
    title={explorerTitle()}
    onCloseRequest={mayCloseWindow}
    maximized={initialWindow.maximized === true}
    w={initialWindow.width}
    h={initialWindow.height}
  >
    {App()}
  </window>
);
