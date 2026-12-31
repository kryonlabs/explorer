#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  . tests/desktop-waits.inc
  folder="$HOME/share/Documents"
  for n in $(seq 101 203); do echo "$n" > "$folder/$n"; done
  "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.8 key ctrl+3 sleep .6
  xdotool key --delay 110 Home Down Right Left ctrl+shift+d sleep 1.5
  cmp "$folder/102" "$HOME/Downloads/102"
  rm "$HOME/Downloads/102"
  xdotool key --delay 110 Home Down ctrl+shift+d sleep 1.5
  cmp "$folder/102" "$HOME/Downloads/102"
  rm "$HOME/Downloads/102"
  # The last item remains focused on Right in the final column, as in
  # compact-native.sh against Thunar. Check the viewport as well as the URI.
  xdotool key --delay 110 End Right sleep .5
  wait_word 203 head 11
  xdotool key ctrl+shift+d sleep 1.5
  cmp "$folder/file name.txt" "$HOME/Downloads/file name.txt"
'
