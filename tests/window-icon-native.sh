#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 25 sh -ec '
  mkdir -p "$ZX_NAMESPACE_ROOT/Downloads"
  build/explorer / /Downloads & pid=$!
  trap "kill $pid || true" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 1
  icon() { xprop -id "$win" _NET_WM_ICON | cksum; }
  before=$(icon)
  xdotool key ctrl+Tab sleep 1
  after=$(icon)
  test "$before" != "$after"
  xdotool key ctrl+Tab sleep 1
  test "$(icon)" = "$before"
  echo "Window icon follows the active tab"
'
