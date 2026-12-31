#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" XDG_CACHE_HOME="$temp/cache"
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 30 sh -ec '
  folder="$HOME/files"
  mkdir -p "$folder/nested" "$folder/beta"
  touch "$folder/alpha beta.txt" "$folder/beta-alpha.txt" "$folder/alphabeta.txt" \
    "$folder/nested/alpha-other-beta.txt" "$folder/alpha_only.txt" "$folder/beta/alpha.txt"
  results() {
    xdotool windowfocus "$win" sleep .8 key ctrl+f sleep .35 type "$2"
    if test "$1" = Thunar; then
      # Move focus out of the live search entry into the results list.
      xdotool sleep 1 mousemove --window "$win" 285 156 click 1
    else
      xdotool key Return sleep .8
    fi
    xdotool key ctrl+a sleep .3 key ctrl+c sleep .35
    xclip -selection clipboard -t text/uri-list -o | tr -d "\r" | sed "s|.*/||" | LC_ALL=C sort
  }
  thunar "$folder" &
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  results Thunar "alpha beta" > "$HOME/Thunar"
  printf "alpha%%20beta.txt\nalpha-other-beta.txt\nalphabeta.txt\nbeta-alpha.txt\n" | diff -u - "$HOME/Thunar"
  thunar -q
  ZX_NAMESPACE_ROOT=/ build/explorer "$folder" & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  for query in "alpha beta" "beta   alpha"; do
    echo clear | xclip -selection clipboard
    results Explorer "$query" | diff -u "$HOME/Thunar" -
    xdotool key Escape sleep .4
  done
  xdotool key ctrl+q
  wait "$pid"
'
