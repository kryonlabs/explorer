import type { Directory } from "ziran/namespace/directory";
export type Branch = { directory: Directory; id?: string; hidden: boolean };
export {
  closeBranches,
  tickBranches,
  refreshBranches,
  expandedRows
} from "./expanded.c";
