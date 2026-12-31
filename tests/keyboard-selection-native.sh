#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export LC_ALL=en_US.UTF-8 HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" XDG_CACHE_HOME="$temp/cache" ZX_NAMESPACE_ROOT=/
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 75 sh -ec '
  folder="$HOME/files"
  mkdir "$folder"
  (cd "$folder" && touch a b c d e f)
  sample() {
    label=$1; shift
    echo clear | xclip -selection clipboard
    xdotool key --delay 65 Home "$@" sleep .15 key ctrl+c sleep .25
    xclip -selection clipboard -t text/uri-list -o > "$HOME/uris"
    printf "%s " "$label"
    tr -d "\r" < "$HOME/uris" | sed "s|^file://$folder/||" | LC_ALL=C sort | paste -sd,
  }
  selections() {
    xdotool windowfocus "$win" sleep .8 key ctrl+2 sleep .45
    sample first End Home
    sample extend Down shift+Down shift+Down
    sample shrink Down shift+Down shift+Down shift+Up
    sample backwards End shift+Up shift+Up
    sample disjoint ctrl+Down ctrl+Down ctrl+space
    sample focus Down ctrl+Down ctrl+Down
    sample range Down ctrl+Down ctrl+Down shift+Down
    sample add Down ctrl+Down ctrl+Down ctrl+shift+End
    sample jumps Down ctrl+Down ctrl+Down shift+Up
    sample both Down ctrl+shift+Down
    sample bothnext Down ctrl+shift+Down shift+Down
    sample gap Down ctrl+Down ctrl+Down ctrl+space shift+Down
    sample shiftspace Down ctrl+Down ctrl+Down shift+space
    sample invert Down shift+Down ctrl+shift+i
    sample right Down Right
    sample left Down Left
    sample switch Down shift+Down ctrl+1 ctrl+2
  }
  thunar "$folder" &
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  selections > "$HOME/Thunar"
  diff -u "$HOME/Thunar" - <<EXPECTED
first a
extend b,c,d
shrink b,c
backwards d,e,f
disjoint a,c
focus b
range b,c,d,e
add b
jumps b,c
both b
bothnext b,c,d
gap d,e
shiftspace b
invert a,d,e,f
right b
left b
switch b,c
EXPECTED
  thunar -q
  "${EXPLORER_TEST_BINARY:-build/explorer}" "$folder" & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  selections > "$HOME/Explorer"
  xdotool key ctrl+q
  wait "$pid"
  diff -u "$HOME/Thunar" "$HOME/Explorer"
'
