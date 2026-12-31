#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  touch "$HOME/share/Documents/first.txt" "$HOME/share/Documents/final.txt"
  mkdir -p "$HOME/Templates/Letters"
  echo "A sample document" > "$HOME/Templates/Letters/Brief.txt"
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+3 sleep .4 key --delay 120 End f i l sleep .4 key ctrl+1 sleep .4 key ctrl+shift+d sleep 1.2
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  . tests/desktop-waits.inc
  # Wait for the mounted New file button, distinct from New folder.
  point=$(wait_word file head 6 exact 440x55+180+115)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+185)) $(($2/2+120)) click 1 sleep .4 key ctrl+a
  xdotool type "Meeting notes.txt"
  xdotool key Return sleep 1
  test -f "$HOME/share/Documents/Meeting notes.txt"
  test ! -s "$HOME/share/Documents/Meeting notes.txt"
  xdotool key ctrl+z sleep 1
  test ! -e "$HOME/share/Documents/Meeting notes.txt"
  xdotool key ctrl+shift+z sleep 1
  test -f "$HOME/share/Documents/Meeting notes.txt"
  # File > Create Document > Letters > Brief.txt uses the same local template
  # hierarchy as a local destination and uploads through the mounted provider.
  xdotool mousemove --window "$win" 600 420 key --delay 210 alt+f d Home Right Return sleep .5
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
