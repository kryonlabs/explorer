export interface CompletionRequest {
  network: boolean;
  relative: boolean;
  remote: boolean;
  uri: string;
  fileAddress: boolean;
  parent: string;
  openParent: string;
  prefix: string;
  fragment: string;
  hidden: boolean;
}
export function completionRequest(text: string, cwd: string, parents: Record<string, string>, showHidden: boolean): CompletionRequest;
export function serverMatches(request: CompletionRequest, items: { name: string; uri: string; file?: boolean }[]): string[];
export function matchNames(names: string[], request: CompletionRequest, text: string): string[];
export function browseMatches(key: string, list: string[], index: number, text: string, request: CompletionRequest): { index?: number; text?: string; clear?: boolean };
