# explorer

A file manager written in Ziran with a Kryon interface, aiming for Thunar
parity on Linux; `make taiji` also builds a TaijiOS ZX guest. README.md is the
user reference (views, previews, shortcuts, undo); docs/THUNAR_PARITY.md
tracks feature parity; docs/TAIJI.md covers the ZX build.

## Layout

| Path | Contents |
| --- | --- |
| `src/app.tsx`, `src/app_host.zi` | TSX application entrypoint and native host wiring |
| `src/*.tsx` | Screen composition: tabs, sidebar, location, previews, dialogs, guests |
| `src/*.zi` | Bookmarks, context menus, locations, file clipboard and native views |
| `tests/` | Model, host, tab, tree, clipboard and interaction tests |
| `scripts/` | Build and test helpers |
| `docs/` | TAIJI.md (ZX build), THUNAR_PARITY.md (parity table) |

## Commands

```sh
make build       # build the desktop app
make check       # type-check
make run         # build and run
make test        # model, host and operation-history tests
make test-ui     # interaction tests on a private Xvfb display
make test-thunar # Thunar comparison tests
make taiji       # build build/explorer.zx for TaijiOS
make test-guest-files  # guest filesystem fixture tests
make install     # install from the current working tree
```

## Pins

- Ziran toolchain: `bbaac5e493973e616e90f1f7ac84dfeb32134194`
- Kryon: `8e008446894c1ed1c8c6003d3ce292ae162e6922`
- data_views: `54ad9b836f34fe6de407ccf9c3e520d03c6bd58f`
- taiji_sdk: `111f6764c088d2b75166f97f616fe2b3f809a94c`

Commit as Waozi <waozi@proton.me>; ordinary changes stay in CHANGELOG's
`Unreleased` section. Tests that open windows run only on private Xvfb with
inherited display/session variables scrubbed; never the live desktop.
