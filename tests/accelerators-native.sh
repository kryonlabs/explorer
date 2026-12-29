#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 25 sh -ec '
  thunar "$HOME" &
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  xdotool windowfocus "$win" sleep .7
  thunar -q
  file="$XDG_CONFIG_HOME/Thunar/accels.scm"
  for i in $(seq 1 40); do
    test -s "$file" && break
    sleep .1
  done
  node tests/accelerators.js "$file"
'
