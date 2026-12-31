#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  mkdir "$HOME/share/.hidden"
  echo private > "$HOME/share/.hidden/private.txt"
  printf missing > "$HOME/share/Documents/name.md"
  build/explorer "$ZX_DAV" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  wait_for_text() {
    for attempt in 1 2 3 4 5 6; do
      sleep .5
      text=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null)
      if printf "%s\n" "$text" | grep -i "$1"; then return; fi
    done
    printf "%s\n" "$text" >&2
    exit 1
  }
  xdotool windowfocus "$win"
  wait_for_text Documents
  xdotool key alt+Return
  wait_for_text "26 bytes"
  xdotool key Escape sleep .4
  for query in "*.txt" "name file"; do
    xdotool key ctrl+f sleep .4 key ctrl+a type "$query"
    xdotool key Return
    wait_for_text "1 matches"
    xdotool key ctrl+a sleep .4 key alt+Return
    wait_for_text "11 bytes"
    xdotool key Escape sleep .4
    if test "$query" = "*.txt"; then
      xdotool key Escape
      wait_for_text Documents
    fi
  done
  xdotool key ctrl+shift+d
  for attempt in 1 2 3 4 5 6; do
    sleep .5
    if test -s "$HOME/Downloads/file name.txt"; then break; fi
  done
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
