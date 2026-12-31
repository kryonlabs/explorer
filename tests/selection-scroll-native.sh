#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  . tests/desktop-waits.inc
  mkdir "$ZX_NAMESPACE_ROOT/Rows"
  (cd "$ZX_NAMESPACE_ROOT/Rows" && touch $(seq 101 400))
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Rows & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" windowsize "$win" 960 640
  wait_folder Rows
  xdotool key ctrl+2 sleep 1 mousemove --window "$win" 390 110 mousedown 1 sleep .2 \
    mousemove --window "$win" 185 625 sleep 2 mouseup 1 sleep .4 key ctrl+c sleep .4
  timeout 3 xclip -selection clipboard -t text/uri-list -o > "$HOME/uris"
  tr -d "\r" < "$HOME/uris" | sed "s|.*/||" | sort -n > "$HOME/selected"
  last=$(tail -1 "$HOME/selected")
  echo "Drag ended on $last"
  # The window fits fewer than twenty rows. The first rows must still be
  # selected when they leave the virtual list during the stationary drag.
  test "$last" -gt 122
  seq 101 "$last" | cmp - "$HOME/selected"
'
