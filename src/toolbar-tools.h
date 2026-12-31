#pragma once
#include <zx.h>

typedef struct {
  const char *id, *binding, *icon, *glyph;
} Tool;
static const Tool tools[] = {{"Back", "Alt+ArrowLeft", "go-previous", "‹"},
                             {"Forward", "Alt+ArrowRight", "go-next", "›"},
                             {"Up", "Alt+ArrowUp", "go-up", "↑"},
                             {"Home", "Alt+Home", "go-home", ""},
                             {"Reload", "Ctrl+R", "view-refresh", "↻"},
                             {"Search", "Ctrl+F", "system-search", "⌕"},
                             {"Icons", "Ctrl+1", "view-grid", "⊞"},
                             {"Detailed list", "Ctrl+2", "view-list", "☰"},
                             {"Compact", "Ctrl+3", "view-list-bullet", "▤"},
                             {"New tab", "Ctrl+T", "tab-new", "+"},
                             {"New folder", "Ctrl+Shift+N", "folder-new", "⊕"},
                             {"Split view", "F3", "view-dual", "◫"},
                             {"Hidden files", "Ctrl+H", "view-reveal", "◉"},
                             {"Terminal", "F4", "utilities-terminal", ">_"},
                             {"Undo", "Ctrl+Z", "edit-undo", "↶"},
                             {"Redo", "Ctrl+Shift+Z", "edit-redo", "↷"},
                             {"New window", "Ctrl+N", "window-new", "▣"},
                             {"Menu", "menu.application", "open-menu", "≡"},
                             {"Zoom in", "Ctrl+=", "zoom-in", "+"},
                             {"Zoom out", "Ctrl+-", "zoom-out", "−"},
                             {"Normal size", "Ctrl+0", "zoom-original", "↺"},
                             {"Trash", "menu.4.trash", "user-trash", ""}};
static const Tool *findTool(Value id) {
  for (int i = 0; i < sizeof(tools) / sizeof(tools[0]); i++)
    if (zx_equal(id, tools[i].id))
      return &tools[i];
  return 0;
}
