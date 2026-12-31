#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 45 sh -ec '
  . tests/desktop-waits.inc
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
      # xclip forks before it owns the selection. Wait for a fresh marker so
      # its delayed ownership cannot overwrite the application copy.
      marker="pending-$1-$key"
      printf "%s" "$marker" | xclip -selection clipboard
      for attempt in $(seq 1 20); do
        seen=$(timeout 2 xclip -selection clipboard -o 2>/dev/null || true)
        if test "$seen" = "$marker"; then break; fi
        sleep .05
      done
      test "$seen" = "$marker"
      xdotool key ctrl+c
      stem=""
      for attempt in $(seq 1 20); do
        stem=$(timeout 2 xclip -selection clipboard -o 2>/dev/null || true)
        if test -n "$stem" && test "$stem" != "$marker"; then break; fi
        sleep .1
      done
      if test -z "$stem" || test "$stem" = "$marker"; then echo "No $1 rename selection for $key" >&2; exit 1; fi
      printf "%s\n" "$stem"
      xdotool key Escape sleep .2
    done
  }
  thunar "$root/home" &
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  read_stems Thunar > "$HOME/thunar-stems"
  thunar -q
  printf "alpha\nbravo.user\ncafé\ndir.test\necho.tar\nfoxtrot.\ngolf.a\n" | diff -u - "$HOME/thunar-stems"
  "${EXPLORER_TEST_BINARY:-build/explorer}" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  wait_folder home
  read_stems Explorer > "$HOME/explorer-stems"
  diff -u "$HOME/thunar-stems" "$HOME/explorer-stems"
  xdotool key --delay 120 a Escape F2 sleep .3 type revised
  xdotool key Return sleep .6
  test -f "$root/home/revised.tar.gz"
  xdotool key ctrl+z sleep .6
  test -f "$root/home/alpha.tar.gz"
  kill "$pid"
  trap - EXIT
'
