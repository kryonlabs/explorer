import { signal } from "ziran";
import { App } from "../src/app";
import { homeDirectory } from "../src/store";
import { onLocalTabsChanged, restoreLocalTabs } from "../src/windows";
import "../explorer.css";

const title = signal("Embedded startup");
onLocalTabsChanged((folders, active, boundary, other, ratio) => {
  title.value = "Embedded " + folders.join(",") + " " + [active, boundary, other, ratio].join("-");
});
const left = homeDirectory + "/left";
restoreLocalTabs([left, left, homeDirectory + "/right", homeDirectory], 2, 2, 1, 36);

export default (
  <window title={title.value} w={960} h={640}>
    {App()}
  </window>
);
