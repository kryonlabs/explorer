#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  for n in alpha bravo charlie delta echo foxtrot golf $(seq -f "sample%03g" 1 513); do echo x > "$HOME/share/Documents/$n.bin"; done
  "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 2
  check_count() {
    xdotool key ctrl+a sleep .4 key alt+Return sleep .6
    text=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null)
    echo "$text" | grep -Ei "Files: *$1|$1 selected items"
    echo "$text" | grep -iF "$2"
    if test "$1" = 521; then
      # Read distinct controls as sparse text, separate from the file list.
      words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | cut -f7,8,12)
      echo "$words" | grep -i Location
      echo "$words" | grep -iF alpha.bin
      set -- $(echo "$words" | grep -iw Next | tail -1)
      test "$#" = 3 || { echo "Next button missing from selection properties"; exit 1; }
      xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+5)) click 1 sleep .5
      import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null | grep -iF golf.bin
    fi
    xdotool key Escape sleep .4
  }
  check_count 521 "1.1 kB (1,051 bytes)"
  xdotool key ctrl+f sleep .4 key ctrl+a
  xdotool type "*.bin"
  xdotool key Return sleep 2
  check_count 520 "1.0 kB (1,040 bytes)"
  xdotool key ctrl+f sleep .4 key ctrl+a
  xdotool type "*.txt"
  xdotool key Return sleep 2 key ctrl+a sleep .4 key ctrl+shift+d sleep 1.5
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
