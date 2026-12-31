#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 42 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  touch "$root/example.txt"
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" / & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep 1
  }
  click_word() {
    for attempt in 1 2 3; do
      text=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12)
      point=$(echo "$text" | grep -i "$1" | head -1)
      if test -n "$point"; then break; fi
      sleep .3
    done
    if test -z "$point"; then echo "$text"; exit 1; fi
    set -- $point "${2:-0}"
    xdotool mousemove --window "$win" $(($1/2+8+$4)) $(($2/2+6)) click 1 sleep .4
  }
  launch
  xdotool key alt+e sleep .4
  click_word Keyboard
  click_word folder 270
  xdotool key F7 sleep .4
  # Back through Rename to the filter without OCR of its faint placeholder.
  xdotool key shift+Tab sleep .2 key shift+Tab sleep .3
  xdotool type "New file"
  xdotool sleep .4 key Tab sleep .3 key F8 sleep .4
  xdotool key shift+Tab sleep .3
  xdotool key ctrl+a
  xdotool type "Sort descending"
  xdotool sleep .4 key Tab sleep .3 key F11 sleep .4
  click_word Save
  kill "$pid"
  wait "$pid" || true
  launch
  xdotool key ctrl+shift+n sleep .4 key ctrl+a
  if import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null | grep -iq "New folder"; then exit 1; fi
  xdotool key Escape Home F7 sleep .4 key ctrl+a
  xdotool type reassigned
  xdotool key Return sleep .6
  test -d "$root/reassigned"
  xdotool key F8 sleep .4 key ctrl+a
  xdotool type "shortcut.txt"
  xdotool key Return sleep .6
  test -f "$root/shortcut.txt"
  xdotool key F11 sleep .6 key End F2 sleep .4 key ctrl+a
  xdotool type "last.txt"
  xdotool key Return sleep .6
  test -f "$root/last.txt"
  test ! -e "$root/example.txt"
  kill "$pid"
'
