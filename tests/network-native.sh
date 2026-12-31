#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
work=$(mktemp -d)
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
export HOME="$work" XDG_DATA_HOME="$work/data" XDG_CONFIG_HOME="$work/config" XDG_STATE_HOME="$work/state" ZX_NAMESPACE_ROOT=/ LC_ALL=C
../../ziran/ziran/tools/private-display timeout 22 sh -ec '
  . tests/desktop-waits.inc
  "${EXPLORER_TEST_BINARY:-build/explorer}" network:/// & pid=$!
  sleep 1
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" mousemove --window "$win" 10 10 sleep .4
  inspect() {
    wait_folder Network
    for attempt in 1 2 3 4 5 6; do
      text=$(import -window "$win" -gravity NorthWest -crop 720x440+185+68 png:- |
        convert - -resize 220% -threshold 65% png:- | tesseract stdin stdout --psm 6)
      if printf "%s\n" "$text" | grep -i "Connect to Server"; then return 0; fi
      sleep .3
    done
    printf "%s\n" "$text" >&2
    return 1
  }
  inspect
  xdotool key F5 sleep .1 key alt+Home sleep .6 key alt+Left sleep 1
  inspect
  kill "$pid"
'
