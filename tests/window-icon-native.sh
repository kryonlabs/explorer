#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  mkdir -p "$ZX_NAMESPACE_ROOT/Downloads"
  "${EXPLORER_TEST_BINARY:-build/explorer}" / /Downloads & pid=$!
  trap "kill $pid || true" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win"
  # The title and themed artwork arrive on separate updates. Ignore empty
  # properties and transient icons while the active folder is changing.
  wait_icon() {
    previous= stable=0
    for attempt in $(seq 1 45); do
      title=$(xdotool getwindowname "$win")
      value=$(xprop -id "$win" _NET_WM_ICON | cksum)
      if [ "$title" = "$1 — File Manager" ] && [ "${value##* }" -gt 1000 ] &&
         [ "$value" != "${2-}" ] && [ "$value" = "${3-$value}" ] &&
         [ "$value" = "$previous" ]; then
        stable=$((stable + 1))
        if [ "$stable" -ge 4 ]; then echo "$value"; return; fi
      else
        stable=0
      fi
      previous=$value
      sleep .15
    done
    echo "Expected $1 icon (different from ${2-any}, matching ${3-any}), got $title [$value]" >&2
    return 1
  }
  before=$(wait_icon "File System")
  xprop -id "$win" _NET_WM_NAME | grep -F "_NET_WM_NAME(UTF8_STRING) = \"File System — File Manager\""
  xdotool key ctrl+Tab
  after=$(wait_icon Downloads "$before")
  xdotool key ctrl+Tab
  wait_icon "File System" "$after" "$before"
  echo "Window icon follows the active tab"
'
