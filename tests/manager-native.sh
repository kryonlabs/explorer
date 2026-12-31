#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
work=$(mktemp -d)
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
export HOME="$work" XDG_DATA_HOME="$work/data" XDG_CONFIG_HOME="$work/config" XDG_STATE_HOME="$work/state" ZX_NAMESPACE_ROOT=/ LC_ALL=C
mkdir -p "$HOME/source" "$HOME/target"
echo text > "$HOME/source/a.txt"
touch "$HOME/source/z file.txt"
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 24 sh -ec '
  build/explorer "$HOME" & pid=$!
  sleep 1
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .4
  name=org.freedesktop.FileManager1
  gdbus wait --session --timeout 5 "$name"
  send() {
    gdbus call --session --dest "$name" --object-path /org/freedesktop/FileManager1 --method "$name.$1" "[\"file://$HOME/$2\"]" ""
    sleep .8
  }
  send ShowFolders target
  xdotool key ctrl+shift+n sleep .3 key ctrl+a
  xdotool type marker
  xdotool key Return sleep .5
  test -d "$HOME/target/marker"
  send ShowItems source/z%20file.txt
  xdotool key F2 sleep .3 key ctrl+a
  xdotool type confirmed.txt
  send ShowItemProperties source/a.txt
  xdotool key Return sleep 1
  test -f "$HOME/source/confirmed.txt"
  test -f "$HOME/source/a.txt"
  info=$(import -window "$win" png:- | convert - -resize 180% png:- | tesseract stdin stdout --psm 6)
  echo "$info"
  echo "$info" | grep -iq Permissions
  echo "$info" | grep -iq Created
  echo "$info" | grep -iq text/plain
  xdotool key Escape ctrl+q
  wait "$pid"
'
