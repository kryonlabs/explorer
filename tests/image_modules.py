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
    if args.strict:
        required = {
            'package://ziran/mui/menu.c': {'Menu'},
            'package://ziran/process/children.c': {'runCapture', 'spawn', 'poll'},
            'package://ziran/icons/icons.c': {'zx_icons_catalog', 'zx_icons_by_name', 'zx_icons_icon'},
        }
        exports = {m['id']: {e['name'] for e in m['exports']} for m in modules if m['id'] in required}
        for module, symbols in required.items():
            missing = symbols - exports.get(module, set())
            if missing:
                raise SystemExit(f'{module} missing exports: {sorted(missing)}')
    remaining = sorted(name for name in names if name != 'explorer' and not name.endswith(('.c', '.css')))
    for group, shared in [('Application', False), ('Shared', True)]:
        paths = [name for name in remaining if name.startswith('package://') == shared]
        print(f'{group} non-C99 modules ({len(paths)})', *paths, sep='\n')
    unexpected = {name for name in remaining if not name.startswith('package://')}
    unexpected.update(name for name in names if '/react/' in name)
    if unexpected:
        raise SystemExit(f'Unexpected runtime modules: {sorted(unexpected)}')
    if args.strict and remaining:
        raise SystemExit('C99 migration incomplete')


if __name__ == '__main__':
    main()
