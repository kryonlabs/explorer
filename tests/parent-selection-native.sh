#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export LC_ALL=en_US.UTF-8 HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" XDG_CACHE_HOME="$temp/cache" ZX_NAMESPACE_ROOT=/
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 52 sh -ec '
  folder="$HOME/files"
  mkdir -p "$folder/zebra/inside" "$folder/zebra/beta"
  (cd "$folder" && mkdir $(seq -f "alpha%03g" 1 530))
  move() {
    echo clear | xclip -selection clipboard
    xdotool key "$1"
    for attempt in $(seq 1 45); do
      if xdotool getwindowname "$win" | grep -q "^$2 "; then break; fi
      sleep .2
    done
    xdotool getwindowname "$win" | grep "^$2 "
    # Thunar updates the title before the folder view is ready for input.
    sleep .8
    if test "$#" = 3; then
      xdotool key ctrl+c sleep .4
      xclip -selection clipboard -o -t text/uri-list | tr -d "\r" | grep -Fx "file://$folder/$3"
    fi
  }
  compare() {
    xdotool windowfocus "$win" sleep 1 key ctrl+2 sleep .4
    move alt+Up zebra zebra/inside
    move alt+Up files zebra
    move alt+Left zebra zebra/inside
    move alt+Left inside
    move alt+Right zebra zebra/inside
    move alt+Right files zebra
    move Return zebra
    move alt+Left files zebra
  }
  thunar "$folder/zebra/inside" &
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  compare
  thunar -q
  build/explorer "$folder/zebra/inside" & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  compare
  xdotool key ctrl+q
  wait "$pid"
'
