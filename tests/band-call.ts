import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { bandSelection } from "../src/rubber-band.c";
export function main(): void {
  const input = parseJson(argv()[1]).value as any;
  input.grid.hit = (i: number) => input.hits[i];
  print(
    JSON.stringify(
      bandSelection(
        input.grid,
        input.start,
        input.end,
        input.initial,
        input.ctrl,
        input.shift
      )
    )
  );
}
