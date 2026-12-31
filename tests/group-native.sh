#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
work=$(mktemp -d)
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
export HOME="$work" XDG_DATA_HOME="$work/data" XDG_CONFIG_HOME="$work/config" XDG_STATE_HOME="$work/state" ZX_NAMESPACE_ROOT="$work/files"
mkdir "$ZX_NAMESPACE_ROOT"
# The private-app user namespace maps supplementary groups to the overflow ID.
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 20 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  touch "$root/a" "$root/b"
  old=$(stat -c %g "$root/a")
  group=$(id -G | tr " " "\n" | grep -vx "$old" | head -1)
  test -n "$group" || { echo "Need a supplementary group"; exit 77; }
  build/explorer & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep .8 key ctrl+a ctrl+shift+g sleep .4 key ctrl+a
  xdotool type "$group"
  xdotool key Return sleep .8
  test "$(stat -c %g "$root/a")" = "$group"
  test "$(stat -c %g "$root/b")" = "$group"
  xdotool key ctrl+z sleep .8
  test "$(stat -c %g "$root/a")" = "$old"
  test "$(stat -c %g "$root/b")" = "$old"
  kill "$pid"
'
