#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" XDG_CACHE_HOME="$temp/cache"
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 45 sh -ec '
  folder="$HOME/files"
  mkdir "$folder"
  (cd "$folder" && touch cafe.txt Cafe.txt café.txt CAFÉ.TXT CAfe.TXT a.txt b.txt 🌸.txt "[ab].txt")
  pattern() {
    echo clear | xclip -selection clipboard
    xdotool windowfocus "$win" key ctrl+s sleep .35
    if test "$app" = Thunar; then
      dlg=$(xdotool search --sync --onlyvisible --name Pattern | head -1)
      xdotool windowfocus "$dlg"
    fi
    xdotool key ctrl+a type "$1"
    if test "$2" = case; then xdotool key --delay 150 Tab space; fi
    if test "$2" = accents; then xdotool key --delay 150 Tab Tab space; fi
    xdotool sleep .15 key Return sleep .4 windowfocus "$win" key ctrl+c sleep .3
    echo "$2"
    xclip -selection clipboard -t text/uri-list -o | tr -d "\r" | sed "s|.*/||" | LC_ALL=C sort
  }
  compare() {
    app=$1
    xdotool windowfocus "$win" sleep 1
    pattern cafe.txt default
    pattern cafe.txt case
    pattern cafe.txt accents
    pattern cafe.txt reset
    pattern "?.txt" single
    pattern "[ab].txt" literal
  }
  thunar "$folder" &
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  compare Thunar > "$HOME/Thunar"
  test "$(grep -ic "[.]txt$" "$HOME/Thunar")" = 19
  grep -qx "%F0%9F%8C%B8.txt" "$HOME/Thunar"
  grep -qx "%5Bab%5D.txt" "$HOME/Thunar"
  thunar -q
  ZX_NAMESPACE_ROOT=/ build/explorer "$folder" & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  compare Explorer > "$HOME/Explorer"
  diff -u "$HOME/Thunar" "$HOME/Explorer"
  xdotool key ctrl+q
  wait "$pid"
'
