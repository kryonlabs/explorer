#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 30 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/source" "$root/destination"
  head -c 3145733 /dev/urandom > "$root/source/data"
  build/explorer /source /destination & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1 key alt+e
  choose() {
    for attempt in 1 2 3; do
      sleep .4
      word=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i "$1" | head -1 | cut -f7,8)
      if test -n "$word"; then break; fi
    done
    test -n "$word"
    set -- $word
    xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1
  }
  choose Preferences
  choose Advanced
  choose Verify
  xdotool key --delay 180 Escape Home ctrl+c ctrl+Tab ctrl+v
  for i in $(seq 1 60); do test ! -f "$root/destination/data" || break; sleep .15; done
  cmp "$root/source/data" "$root/destination/data"
  sleep .5
  xdotool key alt+e sleep .4
  choose operations
  sleep .5
  import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null | tee /dev/stderr | grep -i Verified
  kill "$pid"
'
