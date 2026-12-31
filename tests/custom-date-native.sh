#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  touch -t 202402291230.45 "$ZX_NAMESPACE_ROOT/leap.txt"
  launch() {
    build/explorer & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .9 key ctrl+2 sleep .5
  }
  choose() {
    words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null)
    set -- $(echo "$words" | grep -i "$1" | head -1 | cut -f7,8)
    xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+6)) click 1 sleep .45
  }
  launch
  xdotool key alt+e sleep .5
  choose Preferences
  choose Display
  choose format
  choose format
  choose format
  xdotool key Tab ctrl+a
  xdotool type --delay 55 "%d %b %Y"
  xdotool key Escape sleep .6 key ctrl+q
  wait "$pid"
  launch
  import -window "$win" png:- | convert - -crop 194x28+764+102 +repage -resize 300% png:- | tesseract stdin stdout --psm 7 2>/dev/null | tee /dev/stderr | grep -F "29 Feb 2024"
  xdotool key ctrl+q
  wait "$pid"
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"preferences\",1,0,json_object(\"date\",4,\"fullTitle\",json(\"true\"),\"titleSuffix\",json(\"false\")))"
  mkdir "$ZX_NAMESPACE_ROOT/Dates"
  touch "$ZX_NAMESPACE_ROOT/Dates/new.txt"
  touch -d "yesterday 12:00" "$ZX_NAMESPACE_ROOT/Dates/old.txt"
  build/explorer /Dates & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "^/Dates$" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .7 key ctrl+2 sleep .6
  days=$(import -window "$win" png:- | convert - -crop 194x80+764+102 +repage -resize 300% png:- | tesseract stdin stdout --psm 6 2>/dev/null)
  echo "$days"
  echo "$days" | grep -iq Today
  echo "$days" | grep -iq Yesterday
  kill "$pid"
'
