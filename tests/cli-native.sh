#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 25 sh -ec '
  help=$(build/explorer --help)
  echo "$help" | grep -F -- "--window"
  echo "$help" | grep -F -- "--bulk-rename"
  build/explorer -V | grep -F "File Manager"
  mkdir "$ZX_NAMESPACE_ROOT/First" "$ZX_NAMESPACE_ROOT/Second"
  build/explorer /First & first=$!
  xdotool search --sync --onlyvisible --name First | head -1
  sleep .5
  build/explorer -w --new-tab /Second & second=$!
  xdotool search --sync --onlyvisible --name Second | head -1
  sleep .5
  test "$(xdotool search --onlyvisible --name "File Manager" | wc -l)" = 2
  build/explorer -q
  wait "$first"
  wait "$second"
'
