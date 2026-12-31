#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=C.UTF-8
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  . tests/desktop-waits.inc
  echo x > "$HOME/share/Documents/zzz.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+2 sleep .7
  wait_word Modified head 11
  wait_word Type head 11
  xdotool windowsize "$win" 960 640 sleep .5
  wait_word Modified head 11
  wait_word Type head 11
  point=$(wait_word Size head 11)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+6)) click 1 sleep .6 key Home sleep .3 key ctrl+shift+d
  wait_copy "$HOME/share/Documents/zzz.txt" "$HOME/Downloads/zzz.txt"
  rm "$HOME/Downloads/zzz.txt"
  xdotool click 1 sleep .6 key Home sleep .3 key ctrl+shift+d
  wait_copy "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
