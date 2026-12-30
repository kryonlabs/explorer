import { argv } from "ziran/process/command";
import { parseJson, print } from "ziran";
import { fixture } from "./marks-fixture.c";
export function main(): void {
  const request = parseJson(argv()[1]).value as any;
  const effects: string[] = [];
  const result = fixture(request, {
    draft: request.draft,
    refresh: () => effects.push("refresh"),
    apply: () => effects.push("apply"),
    close: () => effects.push("close")
  });
  print(JSON.stringify({ result, effects, draft: request.draft }));
}
