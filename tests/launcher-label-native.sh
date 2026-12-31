#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" ZX_NAMESPACE_ROOT=/
mkdir "$HOME/files"
../../ziran/ziran/tools/private-display timeout 25 sh -ec '
  for name in trusted plain; do
    printf "[Desktop Entry]\nType=Application\nName=Calendar\nIcon=office-calendar\nExec=/usr/bin/touch %s/ran\n" "$HOME" > "$HOME/files/$name.desktop"
  done
  chmod 700 "$HOME/files/trusted.desktop"
  build/explorer "$HOME/files" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+2 sleep .7
  words=$(import -window "$win" png:- | convert - -crop 290x68+180+100 +repage -resize 300% png:- | tesseract stdin stdout --psm 6 2>/dev/null)
  echo "$words"
  echo "$words" | grep -iq Calendar
  echo "$words" | grep -iq plain.desktop
  test ! -e "$HOME/ran"
'
