#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" ZX_NAMESPACE_ROOT="$temp/files"
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 35 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/home/docs/dir~" "$root/home/docs/private"
  folder="$root/home/docs"
  touch "$folder/visible" "$folder/listed" "$folder/backup~" "$folder/.dot" "$folder/private/visible-child"
  printf "listed\nprivate\n" > "$folder/.hidden"
  selection() {
    xdotool key ctrl+a sleep .3 key ctrl+c sleep .4
    xclip -selection clipboard -t text/uri-list -o | tr -d "\r" | sed "s|.*/||" | LC_ALL=C sort
  }
  compare() {
    echo "Checking $1"
    if test "$1" = Thunar; then
      win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
    else
      win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    fi
    xdotool windowfocus "$win" sleep 1
    selection > "$HOME/$1-default"
    xdotool key ctrl+h sleep .6
    selection > "$HOME/$1-all"
    xdotool key ctrl+h sleep .5
  }
  thunar "$folder" &
  compare Thunar
  printf "dir~\nvisible\n" | diff -u - "$HOME/Thunar-default"
  test "$(wc -l < "$HOME/Thunar-all")" = 7
  thunar -q
  ZX_NAMESPACE_ROOT=/ build/explorer "$folder" & pid=$!
  compare Explorer
  diff -u "$HOME/Thunar-default" "$HOME/Explorer-default"
  diff -u "$HOME/Thunar-all" "$HOME/Explorer-all"
  xdotool key ctrl+f sleep .4 type visible
  xdotool key Return sleep .7
  echo visible > "$HOME/expected"
  selection | diff -u - "$HOME/expected"
  xdotool key Escape sleep .3 key ctrl+q
  wait "$pid"
  export ZX_NAMESPACE_HOME=/home
  build/explorer --select /home/docs/listed & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1 key F2 sleep .4 key ctrl+a type revealed
  xdotool key Return sleep .6
  test -f "$folder/revealed"
  kill "$pid"
'
