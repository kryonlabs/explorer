#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 24 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -m 700 "$root/folder"
  touch "$root/folder/child"
  chmod 600 "$root/folder/child"
  build/explorer /folder & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1
  inspect() {
    mode=$1
    xdotool key alt+Return sleep .65
    point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i permissions | tail -1 | cut -f7,8)
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+10)) $(($2/2+6)) click 1 sleep .5 key ctrl+a
    xdotool type "$mode"
    xdotool key Return sleep .8
    stat -c "%a %n" "$root/folder" "$root/folder/child"
  }
  xdotool key Escape
  inspect 750
  test "$(stat -c %a "$root/folder")" = 750
  test "$(stat -c %a "$root/folder/child")" = 600
  xdotool key Home sleep .25
  inspect 640
  test "$(stat -c %a "$root/folder/child")" = 640
  xdotool key ctrl+z sleep .8
  test "$(stat -c %a "$root/folder/child")" = 600
  # Long metadata must scroll independently of the action buttons.
  xdotool windowsize "$win" 800 480 sleep .5 key Home sleep .25
  inspect 644
  test "$(stat -c %a "$root/folder/child")" = 644
  kill "$pid"
'
