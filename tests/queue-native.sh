#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 65 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/source" "$root/target"
  truncate -s 48M "$root/source/large"
  echo first > "$root/source/next"
  echo waiting > "$root/source/small"
  build/explorer /source /target & pid=$!
  sleep 2
  win=$(xdotool search --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" key Home ctrl+c sleep .3 key ctrl+Tab sleep .3 key ctrl+v
  sleep .25
  locate() {
    import -window "$win" -gravity South -crop 960x45+0+0 png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "$1" | head -1 | cut -f7
  }
  eval "$(xdotool getwindowgeometry --shell "$win")"
  click() {
    x=$(locate "$1")
    test -n "$x"
    xdotool mousemove --window "$win" $((x/2+12)) $((HEIGHT-17)) click 1
    sleep .2
  }
  click Pause
  cc tests/close-window.c -lX11 -o "$HOME/close-window"
  "$HOME/close-window" "$win"
  sleep .4
  kill -0 "$pid"
  xdotool key ctrl+Tab sleep .25 key ctrl+2 sleep .2 key Home Down ctrl+c sleep .25 key ctrl+Tab sleep .25 key ctrl+v
  sleep .3
  echo changed > "$root/source/next"
  xdotool key ctrl+Tab sleep .25 key End ctrl+c sleep .25 key ctrl+Tab sleep .25 key ctrl+v
  sleep .4
  test ! -e "$root/target/small"
  test -n "$(locate waiting)"
  click Resume
  for i in $(seq 1 70); do test ! -f "$root/target/small" || break; sleep .15; done
  test ! -e "$root/target/next"
  cmp "$root/source/large" "$root/target/large"
  cmp "$root/source/small" "$root/target/small"
  sleep .5
  xdotool key ctrl+z
  sleep .7
  test -e "$root/target/large"
  test ! -e "$root/target/small"
  "$HOME/close-window" "$win"
  wait "$pid"
  # A second copy on the same filesystem should finish while the first is paused.
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"preferences\",1,0,json_object(\"copyMode\",3))"
  mkdir "$root/another"
  build/explorer /source /another & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1 key Home ctrl+c sleep .3 key ctrl+Tab sleep .3 key ctrl+v sleep .25
  eval "$(xdotool getwindowgeometry --shell "$win")"
  click Pause
  xdotool key ctrl+Tab sleep .25 key End ctrl+c sleep .25 key ctrl+Tab sleep .25 key ctrl+v sleep .8
  cmp "$root/source/small" "$root/another/small"
  test ! -e "$root/another/large"
  click Resume
  for i in $(seq 1 70); do test ! -f "$root/another/large" || break; sleep .15; done
  cmp "$root/source/large" "$root/another/large"
  "$HOME/close-window" "$win"
  wait "$pid"
'
