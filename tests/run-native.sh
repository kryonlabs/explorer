#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" ZX_NAMESPACE_ROOT="$temp/files"
mkdir "$ZX_NAMESPACE_ROOT"
../../ziran/ziran/tools/private-display timeout 22 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  export ZX_NAMESPACE_ROOT=/
  file="$root/print name;test"
  printf "#!/bin/sh\npwd > launched\n" > "$file"
  chmod 700 "$file"
  build/explorer "$root" & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win"
  ask() {
    xdotool key Home shift+F10
    sleep .4
    xdotool key --delay 110 Home Down Return
    sleep .4
  }
  ask
  xdotool key Escape
  sleep .4
  test ! -e "$root/launched"
  ask
  echo "# changed" >> "$file"
  xdotool key Tab Return
  sleep 1
  test ! -e "$root/launched"
  ask
  xdotool key Tab Return
  for attempt in $(seq 1 40); do
    if test -s "$root/launched"; then break; fi
    sleep .1
  done
  test "$(cat "$root/launched")" = "$root"
  kill "$pid"
'
