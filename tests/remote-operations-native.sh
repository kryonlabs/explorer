#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  mkdir "$HOME/share/Target" "$HOME/share/Source"
  mkdir -p "$HOME/share/Source/Batch/Notes"
  echo sample > "$HOME/share/Source/Batch/Notes/text"
  build/explorer "${ZX_DAV}Target/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 1.5 key --delay 200 F3 F6
  visit() {
    xdotool key ctrl+l sleep .3 key ctrl+a
    xdotool type "${ZX_DAV}$1/"
    xdotool key Return sleep 1.5
  }
  visit Source
  transfer() {
    xdotool key ctrl+a sleep .3 key alt+e sleep .5
    point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i other | sed -n "${1}p" | cut -f7,8)
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+6)) click 1 sleep 1.5
  }
  transfer 1
  diff -r "$HOME/share/Source/Batch" "$HOME/share/Target/Batch"
  xdotool key alt+e sleep .5
  point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i operations | head -1 | cut -f7,8)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+6)) click 1 sleep .6
  import -window "$win" png:- | convert - -resize 220% png:- | tesseract stdin stdout --psm 6 2>/dev/null | grep -i "7 bytes written"
  xdotool key Escape sleep .3
  xdotool key ctrl+z sleep 1.5
  test ! -e "$HOME/share/Target/Batch"
  grep -qx sample "$HOME/share/Source/Batch/Notes/text"
  xdotool key ctrl+shift+z sleep 1.5
  diff -r "$HOME/share/Source/Batch" "$HOME/share/Target/Batch"
  xdotool key F6 sleep .5 key ctrl+a sleep .4 key Delete sleep .5 key Escape sleep .4
  test -f "$HOME/share/Target/Batch/Notes/text"
  xdotool key Delete sleep .5 key Tab sleep .3 key Return sleep 1.5
  test ! -e "$HOME/share/Target/Batch"
  xdotool key F6 sleep .5
  transfer 2
  test ! -e "$HOME/share/Source/Batch"
  grep -qx sample "$HOME/share/Target/Batch/Notes/text"
  xdotool key ctrl+z sleep 1.5
  test ! -e "$HOME/share/Target/Batch"
  grep -qx sample "$HOME/share/Source/Batch/Notes/text"
  xdotool key ctrl+shift+z sleep 1.5
  test ! -e "$HOME/share/Source/Batch"
  grep -qx sample "$HOME/share/Target/Batch/Notes/text"
  visit Documents
  xdotool key ctrl+a sleep .3 key ctrl+shift+d sleep 1
'
