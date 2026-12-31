#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/Drafts.v1" "$root/Second"
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" / & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep 1
  }
  click_word() {
    for attempt in 1 2 3; do
      words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12)
      point=$(echo "$words" | grep -i "$1" | head -1)
      if test -n "$point"; then break; fi
      sleep .3
    done
    if test -z "$point"; then echo "$words"; exit 1; fi
    set -- $point "${2:-0}"
    xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+6+$4)) click 1 sleep .4
  }
  launch
  xdotool key --delay 160 Home ctrl+d End ctrl+d alt+e sleep .5
  click_word Keyboard
  click_word Rename -36
  xdotool type Drafts
  xdotool sleep .4 key Tab sleep .3 key F7 sleep .4
  click_word Save
  xdotool key F7 sleep .5
  xdotool getwindowname "$win" | grep -F Drafts.v1
  xdotool key alt+b sleep .4
  click_word Rename
  xdotool key ctrl+a
  xdotool type Notebook
  xdotool key Return sleep .4 key alt+b sleep .4
  click_word down
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "select * from app_state" | grep "^main|bookmarks|" | grep -F "[\"/Second\",\"/Drafts.v1\"]" | grep Notebook
  kill "$pid"; wait "$pid" || true
  launch
  xdotool key F7 sleep .5
  xdotool getwindowname "$win" | grep -F Drafts.v1
  xdotool key alt+b sleep .4
  click_word Remove
  xdotool key --delay 200 alt+Up End Return sleep .5 key F7 sleep .5
  xdotool getwindowname "$win" | grep -F Second
  sqlite3 "$db" "select * from app_state" | grep "^main|shortcuts|" | grep -v Drafts
  kill "$pid"
'
