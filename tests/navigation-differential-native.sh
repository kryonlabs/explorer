#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 60 sh -ec '
  export LC_ALL=en_US.UTF-8
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/First" "$root/Second" "$root/Third" "$root/Alpha" "$root/Alpine"
  folder() {
    for attempt in $(seq 1 40); do
      title=$(xdotool getwindowname "$win")
      if [ "$title" = "$1 $suffix" ]; then
        echo "$1"
        return
      fi
      sleep .1
    done
    echo "Expected $1 $suffix, got $title" >&2
    exit 1
  }
  address() {
    xdotool key ctrl+l sleep .2 key ctrl+a type --delay 12 "$prefix/$1"
    xdotool sleep .35 key "$2" sleep .25
  }
  check() {
    xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .8
    folder First
    address Second Return
    folder Second
    address Third Return
    folder Third
    xdotool key alt+Left
    folder Second
    # Ctrl+T inherits both directions without moving the original tab.
    xdotool key ctrl+t sleep .5 key alt+Right
    folder Third
    xdotool key alt+1
    folder Second
    xdotool key alt+2
    folder Third
    xdotool key ctrl+w
    folder Second
    # Click empty space to focus each pane independently of key bindings.
    xdotool key F3 sleep .6 mousemove --window "$win" 850 400 click 1 sleep .3 key alt+Right
    folder Third
    xdotool mousemove --window "$win" 400 400 click 1
    folder Second
    xdotool key alt+Left
    folder First
    xdotool mousemove --window "$win" 850 400 click 1
    folder Third
    xdotool key F3 sleep .5
    address alph Tab
    xdotool key Return
    folder Alpha
    address al Tab
    xdotool type ine
    xdotool key Return
    folder Alpine
  }
  prefix=$root
  suffix="- Thunar"
  thunar "$root/First" &
  win=$(timeout 10 xdotool search --sync --onlyvisible --name "First - Thunar" | head -1)
  check > "$HOME/reference"
  thunar -q
  prefix=""
  suffix="— File Manager"
  ../../ziran/ziran/build/ziran-run "$1" /First & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  check > "$HOME/actual"
  diff -u "$HOME/reference" "$HOME/actual"
  cat "$HOME/actual"
' sh "${1:?Pass a compiled Explorer .zx image}"
