# Explorer

Explorer is the Ziran file manager, ported from the legacy Kryon Labs
Explorer (`legacy/kryonlabs/explorer`, kept read-only as the behavior
reference). It is a Kryon application in the [`kryon`](https://git.waozi.xyz/kryon)
organization, pinned as a submodule at `apps/kryon/explorer` in the Tao
checkout.

## Layout and behavior

The port matches the reference screen in the GTK and Thunar style: a
menubar, a toolbar with back/forward/up/home and a breadcrumb location bar,
a tab strip, a places sidebar with bookmarks, icons / detailed list /
compact list views, and a status bar. Keyboard handling follows the
reference shortcut table: navigation (Alt+Left/Right/Up/Home, Backspace),
location (Ctrl+L or Alt+D), search (Ctrl+F), select pattern (Ctrl+S),
rename (F2), delete (Delete), cut/copy/paste (Ctrl+X/C/V), views
(Ctrl+1/2/3), zoom (Ctrl++/-/0), sidebar (F9), menubar (Ctrl+M), tabs
(Ctrl+T/W/Tab) and menus (F10, Alt+letter).

Filesystem access goes through the namespace C service (`modules/namespace`);
UI controls come from `modules/mui`, `modules/ui` and `modules/icons`.

## Build and check

From the Tao checkout root:

    npx tsc -p apps/kryon/explorer/tsconfig.json
    ./ziran check apps/kryon/explorer/explorer.tsx
    ./ziran build apps/kryon/explorer/explorer.tsx --target native -o build/explorer

The native binary needs `ZX_NAMESPACE_ROOT` pointing at the directory the
namespace service serves.

## Pending features

Capabilities still waiting on their C modules are shown as disabled menu
entries or info dialogs: trash and restore, operation undo/redo, file
watching, thumbnails and binary previews, MIME open-with, modified-time
columns, split view, the tree sidebar and multiple windows.

## License

BSD 3-Clause, like the other Ziran applications.
