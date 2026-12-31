#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  touch "$HOME/share/Documents/first.txt" "$HOME/share/Documents/final.txt"
  mkdir -p "$HOME/Templates/Letters"
  echo "A sample document" > "$HOME/Templates/Letters/Brief.txt"
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+3 sleep .4 key --delay 120 End f i l sleep .4 key ctrl+1 sleep .4 key ctrl+shift+d sleep 1.2
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  point=$(import -window "$win" png:- | convert - +repage -crop 700x95+180+100 +repage -resize 240% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -iw new | tail -1 | cut -f7,8)
  set -- $point
  xdotool mousemove --window "$win" $(($1*10/24+187)) $(($2*10/24+106)) click 1 sleep .4 key ctrl+a
  xdotool type "Meeting notes.txt"
  xdotool key Return sleep 1
  test -f "$HOME/share/Documents/Meeting notes.txt"
  test ! -s "$HOME/share/Documents/Meeting notes.txt"
  xdotool key ctrl+z sleep 1
  test ! -e "$HOME/share/Documents/Meeting notes.txt"
  xdotool key ctrl+shift+z sleep 1
  test -f "$HOME/share/Documents/Meeting notes.txt"
  choose() {
    point=$(import -window "$win" png:- | convert - +repage -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep -i "$1" | head -1 | cut -f7,8)
    test -n "$point" || { echo "Missing $1"; exit 1; }
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1 sleep .6
  }
  xdotool key alt+f sleep .5
  choose template
  choose Letters
  choose Brief
  xdotool key ctrl+a
  xdotool type "Proposal.txt"
  xdotool key Return sleep 1.5
  cmp "$HOME/Templates/Letters/Brief.txt" "$HOME/share/Documents/Proposal.txt"
  xdotool key ctrl+z sleep 1.2
  test ! -e "$HOME/share/Documents/Proposal.txt"
  xdotool key ctrl+shift+z sleep 1.2
  cmp "$HOME/Templates/Letters/Brief.txt" "$HOME/share/Documents/Proposal.txt"
  xdotool key ctrl+z sleep 1.2
  echo "Updated template" > "$HOME/Templates/Letters/Brief.txt"
  xdotool key ctrl+shift+z sleep 1.2
  test ! -e "$HOME/share/Documents/Proposal.txt"
  import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 2>/dev/null | grep -i "upload source changed"
'
