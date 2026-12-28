#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  build/explorer "$HOME" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep .7 key ctrl+l sleep .3 key ctrl+a
  xdotool type "$ZX_DAV"
  xdotool key Return
  click_row() {
    for attempt in 1 2 3 4; do
      sleep .7
      words=$(import -window "$win" png:- | convert - +repage -crop 635x195+185+137 +repage -resize 220% -threshold 65% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null)
      row=$(echo "$words" | grep -i "$1" | tail -1 | cut -f8)
      if test -n "$row"; then
        xdotool mousemove --window "$win" 315 $((row*10/22+143)) click 1
        return
      fi
    done
    exit 1
  }
  click_row Documents
  click_row name.txt
  sleep 1
  test -f "$HOME/Downloads/file name.txt"
  xdotool key alt+Up
  click_row Documents
'
