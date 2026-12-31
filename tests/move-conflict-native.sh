#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  . tests/desktop-waits.inc
  root=${ZX_NAMESPACE_ROOT:?}
  test "$root" != /
  mkdir "$root/source" "$root/target"
  echo moved > "$root/source/report.txt"
  echo moved > "$HOME/expected"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /source /target & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus --sync "$win"
  wait_folder source
  xdotool key Home ctrl+x sleep .4 key ctrl+Tab
  wait_folder target
  xdotool key ctrl+v
  wait_copy "$HOME/expected" "$root/target/report.txt"
  wait_absent "$root/source/report.txt"
  echo occupied > "$root/source/report.txt"
  xdotool key ctrl+z sleep .6 key Escape sleep .4 key ctrl+z sleep .6 key ctrl+a
  xdotool type --delay 20 returned.txt
  xdotool key Return
  wait_copy "$HOME/expected" "$root/source/returned.txt"
  wait_absent "$root/target/report.txt"
  grep -qx occupied "$root/source/report.txt"
  echo different > "$HOME/displaced"
  cp "$HOME/displaced" "$root/target/report.txt"
  xdotool key ctrl+shift+z sleep .6 key Tab Return
  wait_copy "$HOME/expected" "$root/target/report.txt"
  wait_absent "$root/source/returned.txt"
  echo another > "$root/source/returned.txt"
  xdotool key ctrl+z sleep .6 key ctrl+a
  xdotool type --delay 20 recovered.txt
  xdotool key Return
  wait_copy "$HOME/expected" "$root/source/recovered.txt"
  grep -qx another "$root/source/returned.txt"
  wait_copy "$HOME/displaced" "$root/target/report.txt"
  grep -qx occupied "$root/source/report.txt"
'
