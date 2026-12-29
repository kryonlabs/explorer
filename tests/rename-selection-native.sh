#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 45 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/home/dir.test"
  cd "$root/home"
  touch alpha.tar.gz bravo.user.js café.txt echo.tar.zst foxtrot. golf.a.gz
  cd - >/dev/null
  export ZX_NAMESPACE_HOME=/home
  read_stems() {
    xdotool windowfocus "$win" sleep .8
    for key in a b c d e f g; do
      xdotool windowfocus "$win" key --delay 120 "$key" Escape F2 sleep .3
      if test "$1" = Thunar; then
        dlg=$(xdotool search --sync --onlyvisible --name Rename | head -1)
        xdotool windowfocus "$dlg"
      fi
      xdotool key ctrl+c sleep .15
      xclip -selection clipboard -o
      echo
      xdotool key Escape sleep .2
    done
  }
  thunar "$root/home" &
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  read_stems Thunar > "$HOME/thunar-stems"
  thunar -q
  printf "alpha\nbravo.user\ncafé\ndir.test\necho.tar\nfoxtrot.\ngolf.a\n" | diff -u - "$HOME/thunar-stems"
  build/explorer & pid=$!
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  read_stems Explorer > "$HOME/explorer-stems"
  diff -u "$HOME/thunar-stems" "$HOME/explorer-stems"
  xdotool key --delay 120 a Escape F2 sleep .3 type revised
  xdotool key Return sleep .6
  test -f "$root/home/revised.tar.gz"
  xdotool key ctrl+z sleep .6
  test -f "$root/home/alpha.tar.gz"
  kill "$pid"
'
