#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  mkdir "$HOME/share/Documents/First" "$HOME/share/Documents/Second"
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key --delay 200 Home ctrl+a Return sleep 1.6
  test "$(cat "$HOME/opened-uri")" = "${ZX_DAV}Documents/file%20name.txt"
  verify_tab() {
    xdotool key "$1" sleep 1 key ctrl+shift+n sleep .4 key ctrl+a
    xdotool type "$3"
    xdotool key Return sleep 1
    test -d "$HOME/share/Documents/$2/$3"
  }
  verify_tab alt+2 First Enter
  verify_tab alt+3 Second Enter
  xdotool key ctrl+w sleep .4 key ctrl+w sleep 1.2
  rm "$HOME/opened-uri"
  xdotool key --delay 200 Home ctrl+a ctrl+Return sleep 1.3
  verify_tab alt+2 First Tabs
  verify_tab alt+3 Second Tabs
  test ! -e "$HOME/opened-uri"
  xdotool key alt+1 sleep 1.2 key End sleep .3 key ctrl+shift+d sleep 1.2
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
