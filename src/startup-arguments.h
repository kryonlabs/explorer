#include "state-access.h"
// Relative arguments are meaningful only inside the window's namespace.
static Value launchDirectory(void) {
  Value root = zx_call(binding("ziran/process/command.c", "zx_command_env"),
                       "ZX_NAMESPACE_ROOT");
  if (!zx_truth(root) || !starts(root, "/"))
    return home();
  Value cwd = zx_call(host("absolute"), "."),
        prefix = zx_call(host("absolute"), root);
  if (!zx_truth(cwd) || !zx_truth(prefix))
    return home();
  if (eq(prefix, "/"))
    return cwd;
  if (zxv_equal(cwd, prefix))
    return zx("/");
  return starts(cwd, zx_join(prefix, "/"))
             ? zx_method(cwd, "slice", zx_length(prefix))
             : home();
}
static void usage(void) {
  printLine("Usage: explorer [OPTIONS] [--] [FILE OR FOLDER]...");
  printLine(
      "  --daemon                 Wait for desktop requests without a window");
  printLine("  --select                 Select each item in its parent folder");
  printLine("  -B, --bulk-rename        Open the bulk renamer");
  printLine("  -w, --window, --new-window    Open a separate window");
  printLine("  --new-tab                Open tabs in a running window when "
            "available");
  printLine("  --location PATH          Start at PATH in a separate window");
  printLine("  -q, --quit               Ask all File Manager windows in this "
            "namespace to close");
  printLine("  -V, --version            Print version information");
  printLine("  -h, --help               Show these options");
}
static Value collectLocal(Value word, int external, int select, int bulk,
                          Value folders, Value locations, Value items) {
  int relative = !starts(word, "/") && !eq(word, "~") && !starts(word, "~/");
  if (relative && (external || indexOf(word, "://") >= 0))
    return zx("Unsupported location");
  Value path = zx_call(store("resolvePath"),
                       relative ? launchDirectory() : home(), word),
        result = statPath(path);
  if (!has(result, "ok") || !has(result, "entry"))
    return zx_join(path, ": ",
                   has(result, "ok") ? zx("Not found")
                                     : zx_get(result, "message"));
  push(locations, path);
  Value item = zx_call(model("fileEntry"), zx_get(result, "entry"));
  int reveal = !eq(path, "/") && (select || !eq(zx_get(item, "kind"), "dir"));
  Value dir = reveal ? zx_call(model("parentPath"), path) : path,
        folder = zxv_undefined();
  for (int k = 0; k < zx_length(folders); k++)
    if (zxv_equal(zx_get(zx_get(folders, k), "path"), dir))
      folder = zx_get(folders, k);
  if (!zx_truth(folder)) {
    folder = folderFor(dir);
    push(folders, folder);
  }
  Value wanted = zx_get(folder, "wanted");
  if (reveal && !has(wanted, path)) {
    Value name = zx_call(model("baseName"), path);
    zx_set(item, "name", name);
    zx_set(item, "path", path);
    zx_set(wanted, path, zx_bool(1));
    if (hidden(name, eq(zx_get(item, "kind"), "file"),
               zx_call(model("hiddenNames"), dir)))
      zx_set(folder, "hidden", zx_bool(1));
    push(items, item);
  }
  return bulk && eq(path, "/") ? zx("The filesystem root cannot be renamed")
                               : zx("");
}
static void openArguments(Value args, Value method) {
  int external = !eq(method, ""),
      resuming =
          external && zx_truth(zx_call(binding("./resident.c", "sleeping")));
  if (resuming)
    zx_call(binding("./resident.c", "wake"));
  int replace = resuming && zx_length(state("tabs")) == 1;
  int first = external && !replace ? zx_length(state("tabs")) : 0;
  Value folders = zx_array(), items = zx_array(), locations = zx_array(),
        failure = zx("");
  int bulk = !external &&
             zx_truth(zx_call(host("bulkArguments"), args));
  int properties = eq(method, "ShowItemProperties"),
      select = bulk || eq(method, "ShowItems") || properties;
  int reuse = active(zx_call(
          binding("./preferences-state.c", "preferenceValue"), "preferTabs")),
      separate = external, literal = external;
  for (int i = external ? 0 : 1; i < zx_length(args); i++) {
    Value word = zx_get(args, i);
    if (eq(zx_call(model("toLower"), zx_method(word, "slice", 0, 5)),
           "file:")) {
      word = zx_call(binding("./locations.c", "localFilePath"), word);
      if (!zx_truth(word)) {
        failure = zx("Invalid local file address");
        continue;
      }
    }
    if (!literal) {
      if (eq(word, "--")) {
        literal = 1;
        continue;
      }
      if (eq(word, "--select") || eq(word, "--bulk-rename") || eq(word, "-B")) {
        select = 1;
        continue;
      }
      if (eq(word, "--help") || eq(word, "--help-all") || eq(word, "-h")) {
        usage();
        forwarded = 1;
        return;
      }
      if (eq(word, "--version") || eq(word, "-V")) {
        printLine("File Manager (development build, ZX API 1)");
        forwarded = 1;
        return;
      }
      if (eq(word, "--quit") || eq(word, "-q")) {
        zx_call(desktopOperation("desktopRequest"),
                zx_props("op", "closeWindows"));
        forwarded = 1;
        return;
      }
      if (eq(word, "--new-tab")) {
        reuse = 1;
        continue;
      }
      if (eq(word, "--location") || eq(word, "--new-window") ||
          eq(word, "--window") || eq(word, "-w")) {
        separate = 1;
        continue;
      }
    }
    if ((!external && eq(word, "trash:///")) ||
        zx_truth(zx_call(binding("./locations.c", "serverAddress"), word))) {
      Value issue =
          queueServer(word, select && !eq(word, "trash:///"), properties, bulk);
      if (zx_truth(issue))
        failure = issue;
      continue;
    }
    if (zx_truth(zx_call(store("virtualName"), word))) {
      if (bulk)
        failure = zx("Choose files or folders to rename");
      separate = 1;
      push(folders, folderFor(word));
      continue;
    }
    if (!zx_truth(word))
      continue;
    if (!literal && starts(word, "-")) {
      failure = zx_join("Unknown option ", word,
                        ". Run explorer --help for available options.");
      continue;
    }
    Value issue =
        collectLocal(word, external, select, bulk, folders, locations, items);
    if (zx_truth(issue))
      failure = issue;
  }
  if (bulk && zx_length(servers)) {
    if (zx_length(folders) || zx_length(servers) > 1)
      failure = zx("Choose items from one server folder per batch");
    if (zx_truth(failure))
      servers = zx_array();
  }
  if (reuse && !separate && !bulk && !zx_truth(failure) &&
      !zx_length(servers) &&
      has(zx_call(desktopCapabilitiesFn()), "windowGroup")) {
    if (!zx_length(locations))
      push(locations, home());
    Value result = zx_call(
        desktopOperation("desktopRequest"),
        zx_props("op", select ? "selectTabs" : "openTabs", "paths", locations));
    if (has(result, "ok")) {
      forwarded = 1;
      return;
    }
  }
  if (!external && zx_length(args) <= 1 &&
      zx_truth(zx_call(binding("./session.c", "restoreSession")))) {
    restored = 1;
    return;
  }
  if (resuming && (!zx_length(folders) || properties))
    zx_call(store("reload"));
  if (properties && zx_length(items)) {
    zx_call(store("showProperties"), items);
    if (zx_truth(failure))
      problem(failure);
    return;
  }
  if (!zx_length(folders) && !external)
    zx_call(store("reload"));
  for (int i = 0; i < zx_length(folders); i++) {
    Value folder = zx_get(folders, i), path = zx_get(folder, "path");
    if (!i && (!external || replace)) {
      if (replace)
        zx_call(store("navigateTracked"), path);
      else {
        Value tab = copyTab(current());
        zx_set(tab, "cwd", path);
        write(storeField("tabs"), zx_list(tab));
        zx_call(store("reload"));
      }
    } else
      zx_call(store("newTab"), path);
    if (active(storeField("error"))) {
      failure = state("error");
      continue;
    }
    if (has(folder, "hidden") && !has(current(), "showHidden"))
      zx_call(store("toggleHidden"));
    zx_set(folder, "tab", zx_get(current(), "id"));
    push(pending, folder);
  }
  if (zx_length(folders))
    zx_call(store("selectTab"), first);
  if (!external && !zx_length(folders) && zx_length(servers))
    openServer();
  else
    tickStartup();
  if (zx_truth(failure))
    problem(failure);
  else if (bulk && !zx_truth(opening))
    zx_call(binding("./bulk.c", "openBulkRenamer"), items, zx_bool(0));
}
