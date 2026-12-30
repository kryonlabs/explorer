import * as list from "./file-list.c";
import "./rubber-band.css";

// Mounted listings subscribe to the same measurements and gesture as local rows.
export const compactLayout = list.compactSignal();
export const outline = list.outlineSignal();
export function cancelHover(row = -1): boolean { return list.cancelHover(row); }
export {
  FileList, CompactList, tickFileList, revealFocus, startBand, moveBand, finishBand,
  scheduleHover, compactName, compactWheel, fileTarget, detailHeader, detailColumns,
  gridRow, fileColumns, iconColumnWidth, paneWidth, rowHeight, displayedIcon, mountedHeight
} from "./file-list.c";
