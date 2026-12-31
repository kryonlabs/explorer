#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 60 sh -ec '
  folder="$ZX_NAMESPACE_ROOT/Columns"
  mkdir "$folder"
  (cd "$folder" && touch $(seq 101 203))
  sample() {
    echo clear | xclip -selection clipboard
    xdotool key --delay 90 Home "$@" sleep .18 key ctrl+c sleep .25
    # Do not read the sentinel while the display is transferring ownership.
    for attempt in $(seq 1 20); do
      if timeout 1 xclip -selection clipboard -t text/uri-list -o > "$HOME/uris" 2>/dev/null &&
         grep -q "^file:" "$HOME/uris"; then break; fi
      sleep .1
    done
    grep -q "^file:" "$HOME/uris" || return 1
    tr -d "\r" < "$HOME/uris" | sed "s|.*/||" | LC_ALL=C sort | paste -sd,
  }
  expect() {
    want="$1"; shift
    actual=$(sample "$@")
    echo "$* selected $actual, expected $want"
    test "$actual" = "$want"
  }
  check() {
    xdotool windowfocus "$win" sleep .8 key ctrl+3 sleep .6
    # Window chrome and zoom determine the number of rows in each app.
    second=$(sample Right)
    rows=$((second-101))
    echo "$rows rows per column"
    test "$rows" -gt 2 && test "$rows" -lt 50 || exit 1
    expect 102 Down
    expect 102 Down Left
    expect "$((second+1))" Down Right
    expect "$((second-1))" Right Up
    expect "$((second-1))" Page_Down
    expect "$second" Page_Down Down
    expect "$((second+1))" Right Down Page_Up
    expect "$second" Right Down Down Page_Up
    expect "$((second-2))" Page_Down Up Page_Down
    expect "$((second-1))" Page_Down Up Up Page_Down
    expect 101,102 shift+Down
    expect "$(seq 101 "$second" | paste -sd,)" shift+Right
    expect 203 End
    expect "$((203-rows))" End Left
    expect 203 End Right
  }
  thunar "$folder" &
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  check
  thunar -q
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Columns & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  check
  xdotool key ctrl+q
  wait "$pid"
'
