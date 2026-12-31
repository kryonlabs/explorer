#!/usr/bin/env python3
"""Run Explorer's checks from source, collecting failures across independent cases."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time

TESTS = Path(__file__).resolve().parent
APP = TESTS.parent
PROJECTS = APP.parents[1]
SDK = PROJECTS / 'ziran/ziran'
ZX = SDK / 'ziran'
SOURCE = APP / 'explorer.c'
BUILD = APP / 'build'
IMAGE = BUILD / 'explorer.zx'
MOVE_CASE = 'sftp-move-replacement-native.sh'
EMBEDDED_MOVE = MOVE_CASE + ':embedded'


def fingerprint(path):
    with path.open('rb') as image:
        return hashlib.file_digest(image, 'sha256').hexdigest()


def changed_outputs(outputs):
    changed = []
    for path, expected in outputs.items():
        try:
            if fingerprint(path) == expected:
                continue
            detail = 'contents changed'
        except OSError as error:
            detail = str(error)
        print(f'FAIL {path.name} during tests ({detail}). Run again with a stable build.', flush=True)
        changed.append(path.name)
    return changed


def inventory():
    cases = {}
    for path in sorted(TESTS.iterdir()):
        if path.suffix in ('.cjs', '.mjs'):
            group = 'unit'
            command = ['node']
            if path.suffix == '.mjs':
                command.append('--experimental-strip-types')
        elif path.suffix == '.sh':
            script = path.read_text()
            if 'private-app' not in script and 'private-display' not in script:
                raise SystemExit(f'{path.name} requires a private display')
            if 'tests/sftp.sh' in script:
                group = 'sftp'
            elif 'tests/webdav.py' in script:
                group = 'webdav'
            elif path.name in ('guest-apps-native.sh', 'embedded-tabs-native.sh'):
                group = 'embedded'
            else:
                group = 'native'
            shell = script.splitlines()[0]
            if shell not in ('#!/bin/sh', '#!/bin/bash'):
                raise SystemExit(f'Unknown shell in {path.name}')
            command = [shell[2:]]
        else:
            continue
        cases[path.name] = (group, [*command, path.relative_to(APP)])
        if path.name == MOVE_CASE:
            cases[EMBEDDED_MOVE] = ('embedded', [*command, path.relative_to(APP), 'embedded'])
    if not cases:
        raise SystemExit('No tests found')
    return cases


def run(label, command, cwd=APP, limit=180):
    print(f'RUN  {label}', flush=True)
    start = time.monotonic()
    # Several private buses can generate long logs. Retain only the tail on failure.
    with tempfile.TemporaryFile() as log:
        try:
            result = subprocess.run(['timeout', '-k', '10', str(limit), *command],
                                    cwd=cwd, stdout=log, stderr=subprocess.STDOUT)
        except OSError as exc:
            print(f'FAIL {label} {exc}', flush=True)
            return False
        elapsed = time.monotonic() - start
        if result.returncode:
            # The bus fixtures run a complete inline script. Its repr in a
            # CalledProcessError can bury the actual failing assertion.
            log.seek(max(0, log.tell() - 65536))
            output = log.read().decode(errors='replace')
            prefix, marker, command_error = output.rpartition('subprocess.CalledProcessError: Command ')
            if marker and len(command_error) > 800:
                output = prefix + marker + command_error[:100] + ' … ' + command_error[-120:]
            output = '\n'.join(line for line in output.splitlines()
                               if not (line.startswith('dbus-daemon[') and
                                       ('Activating service name=' in line or
                                        'Successfully activated service' in line)))
            print(f'{output[-2600:]}\nFAIL {label} (exit {result.returncode}, {elapsed:.1f}s)', flush=True)
            return False
    print(f'PASS {label} ({elapsed:.1f}s)', flush=True)
    return True


def main():
    cases = inventory()
    groups = sorted({group for group, _ in cases.values()})
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--jobs', type=int, choices=(1, 2, 3), default=1,
                        help='independent private desktop tests to run at once (default 1)')
    parser.add_argument('--reference', action='store_true', help='only tests comparing with Thunar')
    parser.add_argument('--list', action='store_true', help='print matching tests without building')
    parser.add_argument('--group', action='append', choices=groups, help='run a group, repeatable')
    parser.add_argument('files', nargs='*', help='exact test filenames, e.g. pattern-native.sh')
    args = parser.parse_args()
    unknown = set(args.files) - cases.keys()
    if unknown:
        parser.error('unknown tests: ' + ', '.join(sorted(unknown)))
    if args.reference and (args.files or args.group):
        parser.error('select reference comparisons by themselves')
    if args.files and args.group:
        parser.error('select either groups or individual files')
    selected = [(name, group, command) for name, (group, command) in cases.items()
                if (not args.group or group in args.group) and (not args.files or name in args.files)]
    if args.reference:
        selected = [case for case in selected if case[1] == 'native'
                    and 'thunar -q' in (TESTS / case[0]).read_text()]
        if not selected:
            parser.error('no Thunar comparisons found')
    selected.sort(key=lambda entry: entry[1] != 'unit')
    if args.list:
        for name, group, _ in selected:
            print(f'{group:10} {name}')
        return 0

    for key in ('DISPLAY', 'WAYLAND_DISPLAY', 'XAUTHORITY', 'DBUS_SESSION_BUS_ADDRESS',
                'EXPLORER_TEST_BINARY', 'ZX_NAMESPACE_ROOT', 'ZX_NAMESPACE_HOME'):
        os.environ.pop(key, None)
    os.environ.update(HARMONY_DESKTOP_RECOVERY='0', OMP_THREAD_LIMIT='1', LC_ALL='C.UTF-8')
    full = not args.group and not args.files and not args.reference
    print(f'{"Full" if full else "Focused"} run, {len(selected)} tests', flush=True)
    failed = []
    blocked = []
    if full:
        checks = [
            ('source types', [SDK / 'node_modules/.bin/tsc', '-p', APP / 'tsconfig.json']),
            ('installed types', [sys.executable, SDK / 'tools/check-installed-types.py', APP / 'tsconfig.json']),
            ('ZX check', [ZX, 'check', SOURCE]),
        ]
        for label, command in checks:
            if not run(label, command, PROJECTS):
                failed.append(label)

    # A developer can rebuild the shared checkout while the desktop cases run.
    # Report that explicitly so mixed results cannot count as a clean run.
    outputs = {}

    def build(label, source, target, output, *options):
        command = [ZX, 'build', source, '--target', target, *options, '-o', output]
        if run(label, command, PROJECTS, limit=600):
            if target in ('zx', 'native'):
                outputs[output] = fingerprint(output)
                print(f'{output.name} SHA-256 {outputs[output]}', flush=True)
            return True
        failed.append(label)
        return False

    filenames = {entry[0] for entry in selected}
    native = any(group in ('native', 'sftp', 'webdav') for _, group, _ in selected)
    ready = True
    if native:
        ready = build('portable image', SOURCE, 'zx', IMAGE)
        if ready:
            if not run('image modules', [sys.executable, TESTS / 'image_modules.py', '--strict', IMAGE]):
                failed.append('image modules')
            ready = build('Linux', IMAGE, 'native', BUILD / 'explorer', '--sdk-from', SOURCE)
            if full and build('web', IMAGE, 'web', BUILD / 'explorer-web', '--sdk-from', SOURCE):
                if not run('same ZX', ['cmp', IMAGE, BUILD / 'explorer-web-web.zx']):
                    failed.append('same ZX')
    embedded = {'embedded-tabs-native.sh', EMBEDDED_MOVE}
    embedded_ready = embedded.isdisjoint(filenames) or build(
        'embedded tabs', TESTS / 'embedded-tabs.tsx', 'native', BUILD / 'embedded-tabs')
    # Keep the build, unit checks and embedded desktop isolated. Each other
    # case has its own display, test home and bus, and shares only the binary.
    passed = 0
    independent = []
    for name, group, command in selected:
        if ((group in ('native', 'sftp', 'webdav') and not ready)
                or (name in embedded and not embedded_ready)):
            blocked.append(name)
        elif args.jobs > 1 and group in ('native', 'sftp', 'webdav'):
            independent.append((name, command))
        elif run(name, command, limit=600 if name in ('guest-apps-native.sh', 'preferences.cjs', 'workflows.cjs') else 180):
            passed += 1
        else:
            failed.append(name)
    if independent:
        with ThreadPoolExecutor(max_workers=args.jobs) as pool:
            results = pool.map(lambda case: run(*case), independent)
            for (name, _), success in zip(independent, results):
                if success:
                    passed += 1
                else:
                    failed.append(name)
    failed.extend(changed_outputs(outputs))
    print(f'{passed}/{len(selected)} tests passed')
    if blocked:
        print('Not run because the required build failed:', ', '.join(blocked))
    if failed:
        print('Failed checks and tests:', ', '.join(failed))
    return int(bool(failed or blocked))


if __name__ == '__main__':
    sys.exit(main())
