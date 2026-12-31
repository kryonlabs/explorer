#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py timeout 32 sh -ec '
  . tests/desktop-waits.inc
  mkdir "$HOME/share/Project notes" "$HOME/share/.private" "$HOME/Project notes"
  "${EXPLORER_TEST_BINARY:-build/explorer}" "$ZX_DAV" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.7
  address() {
    xdotool key ctrl+l sleep .25 key ctrl+a
    xdotool type --delay 55 "$1"
    sleep .3
  }
  complete() {
    address "$1"
    xdotool key Tab sleep .3 key Return sleep 1.1
    if test "$2" = "Project notes"; then
      # Returning to the share should focus the folder with the escaped URI.
      xdotool key alt+Up sleep 1 key Return sleep 1
    fi
    if test "$2" = Documents; then
      xdotool key ctrl+a sleep .3 key ctrl+shift+d sleep 1.5
      wait_copy "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
    fi
    xdotool key ctrl+shift+n sleep .4 key ctrl+a
    xdotool type marker
    xdotool key Return sleep 1
    wait_created "$HOME/share/$2/marker"
    test ! -e "$HOME/Project notes/marker"
    address ..
    xdotool key Return sleep .9
  }
  complete "Project n" "Project notes"
  complete "${ZX_DAV}Doc" Documents
  complete .pr .private
'
