#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=en_US.UTF-8
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  . tests/desktop-waits.inc
  folder="$HOME/share/Documents"
  printf 1234 > "$folder/another.txt"
  printf 123 > "$folder/.hidden-file"
  "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  test -n "$win"
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1
  check_status "2 files.*1 hidden.*15 bytes"
  xdotool key End sleep .35
  check_status "file name.txt.*Text document.*11 bytes"
  xdotool key ctrl+a sleep .35
  check_status "2 selected.*2 files.*15 bytes"
  xdotool key ctrl+h sleep .6 key ctrl+a sleep .35
  check_status "3 selected.*3 files.*18 bytes"
  xdotool key End sleep .3 key ctrl+shift+d
  wait_copy "$folder/file name.txt" "$HOME/Downloads/file name.txt"
  printf 9876543 > "$folder/file name.txt"
  xdotool key F5 sleep .4
  check_status "file name.txt.*7 bytes"
  rm "$folder/file name.txt"
  xdotool key F5 sleep .4
  check_status "2 files.*7 bytes"
  test "$(cat "$HOME/Downloads/file name.txt")" = "from WebDAV"
'
