#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 40 sh -ec '
  xfwm4 --compositor=off & wm=$!
  trap "kill $wm || true" EXIT
  until xprop -root _NET_SUPPORTING_WM_CHECK | grep -q "window id"; do sleep .1; done
  launch() {
    build/explorer & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowactivate --sync "$win" sleep .8
  }
  close() { xdotool key ctrl+q; wait "$pid"; }
  maximized() {
    state=$(xprop -id "$win" _NET_WM_STATE)
    echo "$state"
    echo "$state" | grep -q MAXIMIZED_HORZ
    echo "$state" | grep -q MAXIMIZED_VERT
  }
  normal() {
    geometry=$(xdotool getwindowgeometry --shell "$win")
    echo "$geometry"
    echo "$geometry" | grep -qx WIDTH=858
    echo "$geometry" | grep -qx HEIGHT=563
  }
  launch
  xdotool windowsize --sync "$win" 858 563 sleep .9
  normal
  xdotool key alt+F10 sleep .9
  maximized
  close
  launch
  maximized
  xdotool key alt+F10 sleep .9
  normal
  close
  launch
  normal
  close
'
