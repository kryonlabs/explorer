// Window geometry is read before startup resolves any of the file arguments.
// An option after the -- separator is a literal filename in both places.
export function bulkArguments(args: string[]): boolean {
  for (let i = 1; i < args.length && args[i] !== "--"; i++)
    if (args[i] === "-B" || args[i] === "--bulk-rename") return true;
  return false;
}
