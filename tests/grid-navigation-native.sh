#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 100 sh -ec '
  folder="$ZX_NAMESPACE_ROOT/Grid"
  mkdir "$folder"
  (cd "$folder" && touch $(seq 101 203))
  sample() {
    echo clear | xclip -selection clipboard
    xdotool key --delay 85 Home "$@" sleep .15 key ctrl+c sleep .25
    # The clipboard owner changes asynchronously after Ctrl+C. Wait for the
    # URI target, never retry the input or accept the previous sentinel.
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
  # Use the actual selected URI to measure row wrapping at equal window sizes.
  # Both sides of each transition matter, including the one-pixel resize.
  grid_widths() {
    xdotool windowfocus "$win" sleep .8 key ctrl+1 sleep .4 key ctrl+0 sleep .4
    for width in 722 723 858 859 994 995; do
      xdotool windowsize "$win" "$width" 640 sleep .4
      second=$(sample Down)
      echo "$width $((second-101))"
    done
    xdotool windowsize "$win" 960 640 sleep .4
  }
  check() {
    xdotool windowfocus "$win" sleep .9 key ctrl+1 sleep .6
    second=$(sample Down)
    columns=$((second-101))
    echo "$columns icons per row"
    test "$columns" -ge 3 && test "$columns" -lt 50 || exit 1
    expect 102 Right Up
    expect 102 Right Page_Up
    expect 202 End Left Down
    expect 202 End Left Page_Down
    expect "$((second-1))" Down Left
    expect "$((second+1))" Right Down
    expect 102 Right ctrl+Right ctrl+shift+Right
    expect 104,105 Right ctrl+Right ctrl+shift+Right shift+Right
    xdotool key ctrl+3 sleep .5
    expect 102 Down ctrl+Down ctrl+shift+Down
    expect 104,105 Down ctrl+Down ctrl+shift+Down shift+Down
    expect 103,104 Down ctrl+Down shift+Down
  }
  thunar "$folder" & reference_pid=$!
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  grid_widths > "$HOME/thunar-grid"
  check
  thunar -q
  wait "$reference_pid"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Grid & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  grid_widths > "$HOME/explorer-grid"
  diff -u "$HOME/thunar-grid" "$HOME/explorer-grid"
  check
  xdotool key ctrl+q
  wait "$pid"
'
