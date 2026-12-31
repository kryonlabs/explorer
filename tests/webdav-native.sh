#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  . tests/desktop-waits.inc
  touch "$HOME/share/.hidden.txt"
  mkdir "$HOME/from"
  echo first > "$HOME/from/first.txt"
  echo second > "$HOME/from/second.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" "$HOME/from" & pid=$!
  cleanup() { kill "$pid"; wait "$pid" || true; }
  trap cleanup EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.3 key --delay 180 ctrl+a ctrl+c sleep .4 key ctrl+l sleep .3 key ctrl+a
  xdotool type "$ZX_DAV"
  xdotool key Return sleep .7 key ctrl+2
  click_row() {
    for attempt in 1 2 3 4; do
      sleep .7
      words=$(import -window "$win" png:- | convert - +repage -crop 635x370+185+137 +repage -resize 220% -threshold 65% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null)
      row=$(echo "$words" | grep -i "$1" | tail -1 | cut -f8)
      if test -n "$row"; then
        xdotool mousemove --window "$win" "${2:-315}" $((row*10/22+143)) click 1
        if test -z "${2:-}"; then xdotool sleep .12 click 1; fi
        return
      fi
    done
    echo "Could not find $1 in the WebDAV listing" >&2
    echo "$words" | cut -f12 >&2
    exit 1
  }
  sleep 1
  read_names() {
    import -window "$win" png:- | convert - +repage -crop 635x370+185+137 +repage -resize 220% -threshold 65% png:- | tesseract stdin stdout --psm 6 2>/dev/null
  }
  if read_names | grep -iq hidden; then exit 1; fi
  xdotool key ctrl+h sleep .5
  read_names | tee /dev/stderr | grep -iq hidden
  xdotool key ctrl+h
  click_row Documents
  xdotool sleep .7 key ctrl+2
  click_row name.txt 315
  sleep .7
  test ! -e "$HOME/opened-uri"
  xdotool click --repeat 2 --delay 125 1
  for attempt in $(seq 1 40); do
    if test -s "$HOME/opened-uri"; then break; fi
    sleep .1
  done
  test "$(cat "$HOME/opened-uri")" = "${ZX_DAV}Documents/file%20name.txt"
  test ! -e "$HOME/Downloads/file name.txt"
  xdotool key ctrl+a sleep .4 key ctrl+shift+d
  wait_copy "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  xdotool key alt+Up sleep .8 key ctrl+shift+n sleep .3 key ctrl+a
  xdotool type Incoming
  xdotool key Return sleep .8
  wait_created "$HOME/share/Incoming"
  click_row Incoming
  xdotool sleep .7 key ctrl+2
  for attempt in 1 2 3 4 5; do
    sleep .4
    if read_names | grep -iq empty; then break; fi
  done
  xdotool key ctrl+v
  for attempt in 1 2 3 4 5 6 7 8; do
    if test -f "$HOME/share/Incoming/second.txt"; then break; fi
    sleep .4
  done
  if ! test -f "$HOME/share/Incoming/first.txt"; then
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null
    exit 1
  fi
  wait_copy "$HOME/from/first.txt" "$HOME/share/Incoming/first.txt"
  wait_copy "$HOME/from/second.txt" "$HOME/share/Incoming/second.txt"
  width=$(xdotool getwindowgeometry --shell "$win" | sed -n "s/^WIDTH=//p")
  click_row first $((width-65))
  xdotool sleep .3 key ctrl+a
  xdotool type renamed.txt
  xdotool key Return sleep .8
  wait_copy "$HOME/from/first.txt" "$HOME/share/Incoming/renamed.txt"
  test ! -e "$HOME/share/Incoming/first.txt"
  xdotool key ctrl+d sleep .5
  restart() {
    kill "$pid"
    wait "$pid" || true
    "${EXPLORER_TEST_BINARY:-build/explorer}" "$1" & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep 1
  }
  restart "$HOME/from"
  for attempt in 1 2 3; do
    y=$(import -window "$win" png:- | convert - +repage -crop 186x680+0+0 +repage -resize 220% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i Incoming | head -1 | cut -f8)
    if test -n "$y"; then break; fi
    sleep .3
  done
  test -n "$y"
  xdotool mousemove --window "$win" 57 $((y*10/22+6)) click 2 sleep 1
  create_here() {
    xdotool key ctrl+shift+n sleep .3 key ctrl+a
    xdotool type "$1"
    xdotool key Return sleep .8
    wait_created "$HOME/share/Incoming/$1"
  }
  create_here Middle
  xdotool key ctrl+w sleep .6
  xdotool getwindowname "$win" | grep -i from
  xdotool mousemove --window "$win" 57 $((y*10/22+6)) click 1 sleep 1
  create_here Reopened
  restart "${ZX_DAV}Incoming/"
  create_here Startup
'
