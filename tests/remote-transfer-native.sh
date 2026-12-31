#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  mkdir "$HOME/received" "$HOME/share/Batch"
  for n in $(seq 1 250); do echo "$n" > "$HOME/share/Batch/item$n.txt"; done
  build/explorer "$HOME/received" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  click_word() {
    for attempt in 1 2 3; do
      words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12)
      point=$(echo "$words" | grep -i "$1" | head -1)
      if test -n "$point"; then break; fi
      sleep .3
    done
    if test -z "$point"; then echo "$words"; exit 1; fi
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+6)) click 1 sleep 1
  }
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1 key alt+e sleep .5
  click_word Preferences
  click_word Advanced
  click_word servers
  xdotool key Escape sleep .4 key --delay 170 F3 F6
  visit() {
    xdotool key ctrl+l sleep .3 key ctrl+a
    xdotool type "${ZX_DAV}$1/"
    xdotool key Return sleep 1.5
  }
  visit Batch
  xdotool key --delay 230 End shift+Left sleep .5
  xdotool key alt+e sleep .5
  wait_file() {
    for attempt in $(seq 1 60); do
      if test -f "$1"; then return; fi
      sleep .1
    done
    echo "Missing $1" >&2
    exit 1
  }
  click_word other
  wait_file "$HOME/received/item249.txt"
  wait_file "$HOME/received/item250.txt"
  for n in 249 250; do cmp "$HOME/received/item$n.txt" "$HOME/share/Batch/item$n.txt"; done
  test "$(ls -A "$HOME/received" | wc -l)" = 2
  visit Documents
  xdotool key ctrl+s sleep .4 key ctrl+a
  xdotool type "*.txt"
  xdotool key Return sleep .5 key ctrl+shift+d sleep 1
  wait_file "$HOME/Downloads/file name.txt"
  xdotool key Escape sleep .3 key F6 sleep .3 key ctrl+2 sleep .6
  xdotool mousemove --window "$win" 245 154 mousedown 1 sleep .15 mousemove --window "$win" 275 157 sleep .2 mousemove --window "$win" 740 364 sleep .2 mousemove_relative 2 0 sleep .2 mouseup 1
  wait_file "$HOME/share/Documents/item249.txt"
  cmp "$HOME/received/item249.txt" "$HOME/share/Documents/item249.txt"
'
