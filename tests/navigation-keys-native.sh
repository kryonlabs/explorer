#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 30 sh -ec '
  folder="$ZX_NAMESPACE_ROOT/Browse"
  mkdir -p "$folder/Inside"
  echo content > "$folder/Inside/needle.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Browse & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1 key ctrl+2 sleep .5 key KP_Home Return sleep .7
  xdotool getwindowname "$win" | grep "^Inside "
  # Modified Tab should switch tabs even with path completions open.
  xdotool key ctrl+t sleep .5 key alt+Up sleep .5 key ctrl+l sleep .3 key ctrl+a type /Br
  xdotool sleep .4 key ctrl+Tab sleep .6
  xdotool getwindowname "$win" | grep "^Inside "
  xdotool key alt+d sleep .3 key ctrl+shift+Tab sleep .6
  xdotool getwindowname "$win" | grep "^Browse "
  xdotool key ctrl+w sleep .5
  xdotool getwindowname "$win" | grep "^Inside "
  xdotool key XF86Back sleep .6
  xdotool getwindowname "$win" | grep "^Browse "
  xdotool key XF86Forward sleep .6
  xdotool getwindowname "$win" | grep "^Inside "
  xdotool key XF86Back sleep .5 key XF86Search sleep .4
  xdotool type needle
  xdotool key Return sleep .8 key KP_End Menu sleep .5 key --delay 130 Home Down Return sleep .6
  xdotool getwindowname "$win" | grep "^Inside "
  xdotool key F2 sleep .4 key ctrl+a
  xdotool type found.txt
  xdotool key Return sleep .6
  test "$(cat "$folder/Inside/found.txt")" = content
'
