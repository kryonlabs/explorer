#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 22 sh -ec '
  mkdir "$ZX_NAMESPACE_ROOT/docs"
  build/explorer /docs & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1 key ctrl+n sleep 1
  edit=$(xdotool search --onlyvisible --name "File Manager" | grep -vx "$win" | head -1)
  xdotool windowfocus "$edit" key ctrl+shift+n sleep .4 key ctrl+a
  xdotool type Kept
  xdotool windowfocus "$win" key ctrl+n sleep 1
  test "$(xdotool search --onlyvisible --name "File Manager" | wc -l)" = 3
  xdotool windowfocus "$win" key ctrl+shift+w sleep 1
  wait "$pid"
  test "$(xdotool search --onlyvisible --name "File Manager")" = "$edit"
  xdotool windowfocus "$edit" key Return sleep .8
  test -d "$ZX_NAMESPACE_ROOT/docs/Kept"
  xdotool key ctrl+n sleep 1
  xdotool windowfocus "$edit" key ctrl+q sleep .5
  test "$(xdotool search --onlyvisible --name "File Manager" | wc -l)" = 1
'
