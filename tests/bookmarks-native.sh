#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" ZX_NAMESPACE_ROOT="$temp/files"
mkdir "$ZX_NAMESPACE_ROOT"
../../ziran/ziran/tools/private-display timeout 24 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$XDG_CONFIG_HOME/gtk-3.0" "$root/target name"
  printf "%s\n" "file://$root/target%20name SpecialFolder" "file://remote/tmp SkippedRemote" > "$XDG_CONFIG_HOME/gtk-3.0/bookmarks"
  mkdir -p "$HOME/Custom-Downloads" "$HOME/Desktop"
  printf "%s\n" "XDG_DOWNLOAD_DIR=\"\$HOME/Custom-Downloads\"" "XDG_DESKTOP_DIR=\"\$HOME/\"" > "$XDG_CONFIG_HOME/user-dirs.dirs"
  export ZX_NAMESPACE_ROOT=/
  build/explorer "file://$root" & pid=$!
  sleep 1.5
  win=$(xdotool search --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" key alt+b
  sleep .4
  row() {
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "$1" | head -1 | cut -f8
  }
  wait_row() {
    for attempt in 1 2 3; do
      y=$(row "$1")
      if test -n "$y"; then echo "$y"; return; fi
      sleep .25
    done
    echo "Missing $1" >&2
    exit 1
  }
  y=$(wait_row Import)
  test -n "$y"
  xdotool mousemove --window "$win" 235 $((y/2+6)) click 1
  sleep .4
  y=$(wait_row SpecialFolder)
  test -n "$y"
  xdotool mousemove --window "$win" 58 $((y/2+6)) click 1
  sleep .4
  xdotool key ctrl+shift+n sleep .3 key ctrl+a
  xdotool type confirmed
  xdotool key Return
  sleep .5
  test -d "$root/target name/confirmed"
  y=$(wait_row Downloads)
  test -n "$y"
  test -z "$(row Desktop)"
  xdotool mousemove --window "$win" 58 $((y/2+6)) click 1 sleep .4 key ctrl+shift+n sleep .3 key ctrl+a
  xdotool type located
  xdotool key Return
  sleep .5
  test -d "$HOME/Custom-Downloads/located"
  kill "$pid"
'
