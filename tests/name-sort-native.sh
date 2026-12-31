#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export LC_ALL=en_US.UTF-8 HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" XDG_CACHE_HOME="$temp/cache" ZX_NAMESPACE_ROOT=/
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 25 sh -ec '
  folder="$HOME/files"
  mkdir -p "$folder/Folder2" "$folder/Folder10"
  (cd "$folder" && touch 0 00 01 1 2 007 7 10 a1 a001 a01 a2 a02 a10 a000 a0 A1 A01 \
    á2 Á10 Äb äA foo.txt foo-1.txt foo1.txt foo1-a.txt foo.bar foo.a foo_1.txt \
    fOo1.txt STRASSE2 Straße1 Straße10 Z2 Α1 α10 Α2)
  order() {
    echo clear | xclip -selection clipboard
    xdotool windowfocus "$win" sleep 1 key ctrl+2 sleep .5 key ctrl+a sleep .3 key ctrl+c sleep .4
    # Both applications export the selection in visual order.
    xclip -o -selection clipboard -t text/uri-list | tr -d "\r" | sed "s|.*/||"
  }
  thunar "$folder" &
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  order > "$HOME/Thunar"
  test "$(wc -l < "$HOME/Thunar")" = "$(ls -1 "$folder" | wc -l)"
  head -10 "$HOME/Thunar" | paste -sd, | grep -qx "Folder2,Folder10,0,00,1,01,2,7,007,10"
  thunar -q
  "${EXPLORER_TEST_BINARY:-build/explorer}" "$folder" & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  order | diff -u "$HOME/Thunar" -
  xdotool key ctrl+q
  wait "$pid"
'
