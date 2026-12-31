#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 44 sh -ec '
  . tests/desktop-waits.inc
  mkdir "$ZX_NAMESPACE_ROOT/docs"
  touch "$ZX_NAMESPACE_ROOT/docs/Blueberry.txt"
  launch() {
    build/explorer /docs & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .9 key ctrl+2 sleep .5
  }
  words() {
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12
  }
  choose() {
    for n in 1 2 3 4 5 6; do
      sleep .4
      point=$(words | grep -i "$1" | head -1)
      if test -n "$point"; then
        set -- $point
        xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+6)) click 1 sleep .4
        return
      fi
      xdotool mousemove --window "$win" 455 390 click --repeat 2 5
    done
    words
    exit 1
  }
  launch
  point=$(wait_word Blueberry)
  orig=${point%%[[:space:]]*}
  xdotool mousemove --window "$win" 167 340 sleep .2 mousedown 1 sleep .35 mousemove --window "$win" 261 340 sleep .35 mouseup 1
  for attempt in 1 2 3 4 5; do
    sleep .3
    point=$(wait_word Blueberry)
    after=${point%%[[:space:]]*}
    if test "$after" -gt $((orig+150)); then break; fi
  done
  echo "$orig $after"
  test "$after" -gt $((orig+150))
  xdotool key alt+e
  choose Preferences
  choose Stack
  choose multiple
  xdotool key Escape sleep .4 key ctrl+q
  wait "$pid"
  launch
  point=$(wait_word Blueberry)
  current=${point%%[[:space:]]*}
  test "$after" = "$current"
  xdotool key F3 sleep .7
  labels=$(words | grep -i Blueberry)
  echo "$labels"
  test "$(echo "$labels" | wc -l)" = 2
  test "$(echo "$labels" | cut -f1 | sort -u | wc -l)" = 1
  xdotool key ctrl+q sleep .4 key Escape sleep .5
  kill -0 "$pid"
  xdotool key ctrl+q sleep .4 key Tab Return
  wait "$pid"
'
