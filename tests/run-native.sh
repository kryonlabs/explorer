#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" ZX_NAMESPACE_ROOT="$temp/files"
mkdir "$ZX_NAMESPACE_ROOT"
../../ziran/ziran/tools/private-display timeout 36 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  export ZX_NAMESPACE_ROOT=/
  file="$root/print name;test"
  printf "#!/bin/sh\npwd > launched\n" > "$file"
  chmod 700 "$file"
  build/explorer "$root" & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.4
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
  choose() {
    sleep .5
    point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -iw "$1" | head -1 | cut -f7,8)
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+6)) click 1
  }
  xdotool key alt+e
  choose Preferences
  choose Advanced
  choose scripts
  xdotool key --delay 180 Escape Home Return sleep .5
  test ! -e "$root/launched"
  xdotool key Tab Return
  for attempt in $(seq 1 40); do
    if test -s "$root/launched"; then break; fi
    sleep .1
  done
  test "$(cat "$root/launched")" = "$root"
  kill "$pid"
'
