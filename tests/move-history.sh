#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
out=$(mktemp -d /tmp/explorer-move-history-XXXXXXXX)
trap 'rm -r "$out"' EXIT
../../ziran/ziran/ziran build tests/move-history.ts --target native -o "$out/check"
../../ziran/ziran/tools/private-app timeout 20 sh -ec '
  root=${ZX_NAMESPACE_ROOT:?}
  test "$root" != /
  mkdir "$root/from" "$root/to"
  printf moved > "$root/from/report.txt"
  printf a > "$root/from/a"
  printf b > "$root/from/b"
  "$1"
  test "$(cat "$root/to/report.txt")" = moved
  test "$(cat "$root/to/a")" = a
  test "$(cat "$root/to/b")" = b
' sh "$out/check"
