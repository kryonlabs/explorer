#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 25 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/docs"
  for name in alpha bravo charlie delta echo foxtrot zebra; do
    touch "$root/destination-$name"
    ln -s "../destination-$name" "$root/docs/$name"
  done
  build/explorer /docs & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1 key ctrl+a sleep .3 key alt+Return sleep .7
  inspect() {
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12
  }
  words=$(inspect)
  echo "$words" | grep -i destination-alpha
  echo "$words" | grep -i location
  set -- $(echo "$words" | grep -iw next | tail -1)
  xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+5)) click 1 sleep .5
  inspect | grep -i destination-zebra
  kill "$pid"
'
