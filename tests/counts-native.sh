#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 45 sh -ec '
  folder="$ZX_NAMESPACE_ROOT/docs/Archive"
  mkdir -p "$folder"
  for number in $(seq 1 128); do touch "$folder/$number"; done
  touch "$folder/.hidden"
  build/explorer /docs & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1 key ctrl+2 sleep .5 key alt+e
  choose() {
    for attempt in $(seq 1 14); do
      sleep .35
      word=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i "$1" | head -1 | cut -f7,8)
      if test -n "$word"; then
        set -- $word
        xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1
        return
      fi
      xdotool mousemove --window "$win" 455 390 click --repeat 3 5
    done
    exit 1
  }
  choose Preferences
  choose Display
  choose counts
  xdotool key Escape sleep .9
  read_size() {
    import -window "$win" png:- | convert - -crop 120x28+504+102 +repage -resize 300% png:- | tesseract stdin stdout --psm 7 2>/dev/null | tee /dev/stderr
  }
  read_size | grep "129 items"
  touch "$folder/another"
  xdotool key F5 sleep 1
  read_size | grep "130 items"
  kill "$pid"
'
