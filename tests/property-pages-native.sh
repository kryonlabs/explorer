#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=C
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export HOME="$work" XDG_DATA_HOME="$work/data" XDG_CONFIG_HOME="$work/config" XDG_STATE_HOME="$work/state" XDG_CACHE_HOME="$work/cache" ZX_NAMESPACE_ROOT=/
mkdir "$XDG_DATA_HOME" "$XDG_STATE_HOME" "$XDG_CONFIG_HOME" "$HOME/files"
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 32 sh -ec '
  root="$HOME/files"
  convert -size 4x4 xc:green "$root/photo.png"
  build/explorer "$root" & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1
  choose() {
    sleep .6
    words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep "^5" | cut -f7,8,12)
    point=$(echo "$words" | grep -iw "$1" | tail -1)
    test -n "$point" || { echo "$words"; echo "Missing $1"; exit 1; }
    echo "$point"
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+6)) click 1
  }
  xdotool key Home sleep .2 key alt+Return
  choose Emblems
  choose Favorite
  choose Apply
  sleep .5
  grep -rlF "\"emblems\":1" "$XDG_DATA_HOME" "$XDG_STATE_HOME" "$XDG_CONFIG_HOME"
  xdotool key Home sleep .2 key alt+Return
  choose Additional
  choose Image
  image=$(xdotool search --sync --onlyvisible --name "^Image$" | head -1)
  xdotool windowfocus "$image" key Escape
  kill "$pid"
'
