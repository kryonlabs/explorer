#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
work=$(mktemp -d)
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
export HOME="$work" XDG_DATA_HOME="$work/data" XDG_CONFIG_HOME="$work/config" XDG_STATE_HOME="$work/state" ZX_NAMESPACE_ROOT=/ LC_ALL=C
mkdir -p "$HOME/files"
mkdir -p "$XDG_DATA_HOME"
echo original > "$HOME/remember me.txt"
/usr/bin/python3 - <<'PY'
from gi.repository import GLib
from pathlib import Path
import os
items = GLib.BookmarkFile()
uri = (Path.home() / 'remember me.txt').as_uri()
items.set_mime_type(uri,'text/plain')
items.add_application(uri, 'Viewer', 'viewer %u')
items.to_file(os.environ['XDG_DATA_HOME']+'/recently-used.xbel')
PY
../../ziran/ziran/tools/private-display timeout 26 sh -ec '
  build/explorer --location "$HOME/files" & pid=$!
  sleep 1
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus --sync "$win" sleep .4
  wait_title() {
    for attempt in $(seq 1 30); do
      case "$(xdotool getwindowname "$win")" in "$1 "*) sleep .3; return 0;; esac
      sleep .1
    done
    xdotool getwindowname "$win"
    exit 1
  }
  xdotool key ctrl+t sleep .4 key ctrl+l
  sleep .3
  xdotool key ctrl+a
  xdotool type recent:///
  xdotool key Return
  wait_title Recent
  xdotool key Home shift+F10 sleep .4 key --delay 120 Home Down Return
  wait_title "${HOME##*/}"
  xdotool key ctrl+c sleep .3 key ctrl+w
  wait_title files
  xdotool key ctrl+v
  for attempt in $(seq 1 40); do
    if test -f "$HOME/files/remember me.txt"; then break; fi
    sleep .1
  done
  cmp "$HOME/remember me.txt" "$HOME/files/remember me.txt"
  xdotool key ctrl+l sleep .3 key ctrl+a
  xdotool type recent:///
  xdotool key Return sleep .7 key Home Delete
  sleep 1
  xdotool key ctrl+q
  wait "$pid"
'
test "$(cat "$HOME/remember me.txt")" = original
if grep -q remember "$XDG_DATA_HOME/recently-used.xbel"; then exit 1; fi
