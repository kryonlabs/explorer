import { bulkSignal } from "./bulk.c";
export const bulkOpen = bulkSignal();
export {
  BulkRenamer,
  addBatchPaths,
  bulkKey,
  openBulkRenamer,
  renameSelected
} from "./bulk.c";
