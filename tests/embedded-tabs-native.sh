#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 25 sh -ec '
  export ZX_NAMESPACE_HOME=/home PATH="$PWD/../terminal/build:$PATH" OMP_THREAD_LIMIT=1
  mkdir -p "$ZX_NAMESPACE_ROOT/home/left" "$ZX_NAMESPACE_ROOT/home/right" "$ZX_NAMESPACE_ROOT/ignored"
  build/embedded-tabs --location /ignored & pid=$!
  trap "kill $pid" EXIT
  prefix="^Embedded /home/left,/home/left,/home/right,/home "
  win=$(xdotool search --sync --onlyvisible --name "${prefix}2-2-1-36$" | head -1)
  xdotool windowfocus "$win" sleep 1 key F6 sleep .55
  xdotool getwindowname "$win"
  xdotool getwindowname "$win" | grep -Eq "${prefix}1-2-2-36$"
  xdotool key ctrl+shift+n sleep .4 key ctrl+a
  xdotool type from-left
  xdotool key Return sleep .6
  test -d "$ZX_NAMESPACE_ROOT/home/left/from-left"
  xdotool key F6 sleep .55
  xdotool getwindowname "$win"
  xdotool getwindowname "$win" | grep -Eq "${prefix}2-2-1-36$"
  xdotool key ctrl+shift+n sleep .4 key ctrl+a
  xdotool type from-right
  xdotool key Return sleep .6
  selected="$ZX_NAMESPACE_ROOT/home/right/from-right"
  test -d "$selected"
  xdotool key Home sleep .3 key F4
  terminal=$(timeout 6 xdotool search --sync --onlyvisible --name Terminal | head -1)
  xdotool windowfocus "$terminal" sleep .6 type "pwd > checked"
  xdotool key Return
  for attempt in $(seq 1 40); do
    test -s "$selected/checked" && break
    sleep .1
  done
  echo "Terminal opened at $(cat "$selected/checked")"
  test "$(cat "$selected/checked")" = "$selected"
  xdotool windowraise "$win" windowfocus "$win" sleep .4 key ctrl+l sleep .4 key ctrl+a type sftp://127.0.0.1:2222/
  xdotool key Return sleep .7
  xdotool getwindowname "$win" | grep -Eq "${prefix}2-2-1-36$"
  import -window "$win" png:- | convert - +repage -gravity South -crop 960x32+0+0 +repage -resize 200% png:- |
    tesseract stdin stdout --psm 7 2>/dev/null | grep -i "Network connections require desktop filesystem access"
'
