#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 40 sh -ec '
  . tests/desktop-waits.inc
  root=${ZX_NAMESPACE_ROOT:?}
  test "$root" != /
  mkdir "$root/source" "$root/target"
  echo original > "$root/source/report.txt"
  echo original > "$HOME/expected"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /source /target & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus --sync "$win"
  wait_folder source
  xdotool key Home ctrl+c sleep .4 key ctrl+Tab
  wait_folder target
  xdotool key ctrl+v
  wait_copy "$HOME/expected" "$root/target/report.txt"
  xdotool key ctrl+z
  wait_absent "$root/target/report.txt"
  echo occupied > "$root/target/report.txt"
  xdotool key ctrl+shift+z sleep .6 key Escape sleep .4
  grep -qx occupied "$root/target/report.txt"
  xdotool key ctrl+shift+z sleep .6 key ctrl+a type recovered.txt
  xdotool key Return
  wait_copy "$HOME/expected" "$root/target/recovered.txt"
  grep -qx occupied "$root/target/report.txt"

  xdotool key ctrl+Tab
  wait_folder source
  xdotool key Home shift+Delete sleep .5 key Escape sleep .4
  grep -qx original "$root/source/report.txt"
  xdotool key Home Delete
  wait_absent "$root/source/report.txt"
  echo newer > "$root/source/report.txt"
  xdotool key ctrl+z sleep .6 key Tab Return
  wait_copy "$HOME/expected" "$root/source/report.txt"
  xdotool key ctrl+shift+z sleep .8
  grep -qx newer "$root/source/report.txt"
  xdotool key ctrl+z
  wait_copy "$HOME/expected" "$root/source/report.txt"

  xdotool key Home Delete
  wait_absent "$root/source/report.txt"
  xdotool key ctrl+Tab
  wait_folder target
  rmdir "$root/source"
  xdotool key ctrl+z sleep .5 key Escape sleep .4
  test ! -e "$root/source"
  xdotool key ctrl+z sleep .5 key Tab Return
  wait_copy "$HOME/expected" "$root/source/report.txt"
  xdotool key ctrl+shift+z
  wait_absent "$root/source"
  grep -qx occupied "$root/target/report.txt"
  grep -qx original "$root/target/recovered.txt"
'
