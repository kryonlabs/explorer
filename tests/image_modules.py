"""Inspect actual ZX module identities, including code from shared packages."""
import argparse
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
ZX = ROOT.parents[1] / 'ziran/ziran/ziran'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--strict', action='store_true', help='require all code to be C99')
    parser.add_argument('image', type=Path, nargs='?', default=ROOT / 'build/explorer.zx')
    args = parser.parse_args()
    with subprocess.Popen([ZX, 'inspect', args.image], stdout=subprocess.PIPE) as proc:
        modules = json.load(proc.stdout)['modules']
    if proc.returncode:
        raise SystemExit(proc.returncode)
    names = {m['id'] for m in modules}
    if 'explorer' not in names or not any('/gtk3/' in name for name in names):
        raise SystemExit('Expected the Explorer entry and GTK 3 modules')
    remaining = sorted(name for name in names if name != 'explorer' and not name.endswith(('.c', '.css')))
    for group, shared in [('Application', False), ('Shared', True)]:
        paths = [name for name in remaining if name.startswith('package://') == shared]
        print(f'{group} non-C99 modules ({len(paths)})', *paths, sep='\n')
    removed = {'src/app-host.ts', 'src/startup-host.ts', 'src/dialogs.tsx',
               'src/keys.ts', 'src/drag.ts', 'src/menu-navigation.ts', 'src/views.tsx',
               'src/application-menu.tsx', 'src/bulk-picker.ts', 'src/guest-apps.ts',
               'src/actions.ts', 'src/resident.ts', 'src/shortcuts.ts',
               'src/bindings.ts', 'src/shortcut-editor.tsx', 'src/toolbar.ts',
               'src/toolbar-editor.tsx', 'src/bulk-data.ts', 'src/preview-pane.ts',
               'src/launch-mode.ts', 'src/locations.ts', 'src/server-preview.ts',
               'src/help.ts', 'src/capabilities.ts', 'src/network.ts',
               'src/windows.ts', 'src/file-list.tsx', 'src/bulk.ts',
               'src/columns.tsx', 'src/geometry.ts', 'src/session.ts',
               'src/preferences.ts', 'src/artwork.ts', 'src/marks.tsx',
               'src/folder-counts.ts', 'src/expanded.ts', 'src/rename-plan.ts',
               'src/store.ts', 'src/typeahead.ts', 'src/click.ts', 'src/places.ts',
               'src/copy-policy.ts', 'src/navigation.ts', 'src/navigation-state.ts',
               'src/devices.ts', 'src/devices-state.ts'}
    unexpected = names & removed | {name for name in names if '/react/' in name}
    if unexpected:
        raise SystemExit(f'Unexpected runtime modules: {sorted(unexpected)}')
    if args.strict and remaining:
        raise SystemExit('C99 migration incomplete')


if __name__ == '__main__':
    main()
