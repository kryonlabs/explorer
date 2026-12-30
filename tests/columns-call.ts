import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { columnDefaults, dragColumns, editColumn } from "../src/column-model.c";
import { fixture } from "./columns-fixture.c";
export function main(): void {
  const request = parseJson(argv()[1]).value as any;
  const effects: unknown[] = [];
  const bindings = {
    ...request.host,
    columnDefaults,
    dragColumns,
    editColumn,
    bounds: (name: string) => request.boxes[name],
    focusFiles: () => effects.push(["focusFiles"]),
    save: (rows: unknown) => effects.push(["save", rows]),
    saveAutomatic: (enabled: boolean) => effects.push(["saveAutomatic", enabled])
  };
  const result = fixture(bindings, request);
  print(JSON.stringify({ result, effects, host: request.host, drag: bindings.drag }));
}
