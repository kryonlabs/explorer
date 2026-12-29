import { explorerTitle, mayCloseWindow } from "./src/windows";
import { App } from "./src/app";
import "./explorer.css";

export default (
  <window title={explorerTitle()} onCloseRequest={mayCloseWindow} w={960} h={640}>
    {App()}
  </window>
);
