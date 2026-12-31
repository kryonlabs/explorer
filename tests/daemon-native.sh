#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export HOME="$work" XDG_DATA_HOME="$work/data" XDG_CONFIG_HOME="$work/config" XDG_STATE_HOME="$work/state"
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 28 sh -ec '
  app=${EXPLORER_BIN:-build/explorer}
  mkdir "$HOME/One" "$HOME/Two"
  export ZX_NAMESPACE_ROOT=/
  "$app" --daemon & pid=$!
  trap "kill $pid || true" EXIT
  name=org.freedesktop.FileManager1
  gdbus wait --session --timeout 6 "$name"
  hidden() {
    sleep .6
    kill -0 "$pid"
    test -z "$(xdotool search --onlyvisible --name "File Manager" || true)"
  }
  hidden
  gdbus call --session --dest "$name" --object-path /org/freedesktop/FileManager1 --method "$name.ShowFolders" "[\"file://$HOME/One\"]" ""
  win=$(xdotool search --sync --onlyvisible --name One | head -1)
  xdotool windowfocus "$win" sleep .5 key ctrl+q
  hidden
  "$app" --new-tab "$HOME/Two"
  xdotool search --sync --onlyvisible --name Two
  xdotool windowfocus "$win" sleep .5 key ctrl+w
  hidden
  "$app" --quit
  wait "$pid"
  trap - EXIT
'
