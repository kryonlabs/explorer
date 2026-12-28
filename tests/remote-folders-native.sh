#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  mkdir -p "$HOME/source/Batch/Notes/Empty" "$HOME/received"
  echo confidential > "$HOME/source/Batch/Notes/.hidden"
  echo report > "$HOME/source/Batch/Notes/report.txt"
  build/explorer "$HOME/source" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 1.2 key --delay 180 ctrl+a ctrl+c
  visit() {
    xdotool key ctrl+l sleep .3 key ctrl+a
    xdotool type "$1"
    xdotool key Return sleep 1.5
  }
  visit "$HOME/received"
  xdotool key --delay 180 F3 F6
  visit "$ZX_DAV"
  xdotool key ctrl+v sleep 2
  diff -r "$HOME/source/Batch" "$HOME/share/Batch"
  xdotool key ctrl+s sleep .4 key ctrl+a
  xdotool type Batch
  xdotool key Return sleep .5 key alt+e sleep .5
  point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i other | head -1 | cut -f7,8)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+6)) click 1 sleep 1.5
  diff -r "$HOME/source/Batch" "$HOME/received/Batch"
  visit "${ZX_DAV}Documents/"
  xdotool key ctrl+a sleep .4 key ctrl+shift+d sleep 1
'
