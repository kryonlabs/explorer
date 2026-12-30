#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 40 sh -ec '
  folder="$ZX_NAMESPACE_ROOT/Grid"
  mkdir "$folder"
  (cd "$folder" && touch $(seq 101 140))
  measure() {
    xdotool windowfocus "$win" sleep 1
    xdotool getwindowgeometry --shell "$win" | grep -E "^(WIDTH|HEIGHT)="
    xdotool key ctrl+1 sleep .4 key Home Down sleep .4 key ctrl+c sleep .4
    timeout 3 xclip -selection clipboard -t text/uri-list -o > "$HOME/uris"
    test -s "$HOME/uris"
    tr -d "\r" < "$HOME/uris" | sed "s|.*/||"
  }
  thunar "$folder" & reference_pid=$!
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  measure > "$HOME/reference"
  cat "$HOME/reference"
  thunar -q
  wait "$reference_pid"
  echo cleared | xclip -selection clipboard
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Grid & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  measure > "$HOME/actual"
  xdotool key ctrl+q
  wait "$pid"
  trap - EXIT
  diff -u "$HOME/reference" "$HOME/actual"
'
