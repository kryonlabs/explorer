#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" XDG_CACHE_HOME="$temp/cache" ZX_NAMESPACE_ROOT=/
mkdir -p "$HOME/docs"
echo first > "$HOME/docs/note.txt"
printf '#!/bin/sh\ncp -- "$1" "%s/opened"\n' "$HOME" > "$HOME/keep"
chmod 700 "$HOME/keep"
../../ziran/ziran/tools/private-display timeout 55 sh -ec '
  . tests/desktop-waits.inc
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" "$HOME/docs" & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    wait_folder docs
    explorer=$win
    xdotool windowfocus "$win" sleep .8
  }
  launch
  xdotool key ctrl+q
  wait "$pid"
  sqlite3 "$XDG_DATA_HOME/ziran/explorer/data.db" "insert or replace into app_state values(\"main\",\"shortcuts\",1,0,json_object(\"menu.1.openWith\",\"F7\"))"
  launch
  choose() {
    xdotool windowfocus "$explorer" key Home F7
    win=$(timeout 8 xdotool search --sync --onlyvisible --name "Select Application" | head -1)
    xdotool windowfocus "$win" sleep .5
  }
  choose
  if [ -n "${SHOT:-}" ]; then import -window "$win" "$SHOT-chooser.png"; fi
  # An unknown program is reported and leaves the chooser open.
  windows() { xdotool search --onlyvisible --name "" 2>/dev/null | sort; }
  windows > "$HOME/before"
  xdotool key alt+m sleep .4
  xdotool type missing-program
  xdotool key Return sleep .6
  if [ -n "${SHOT:-}" ]; then import -window root "$SHOT-missing.png"; fi
  alert=$(windows | comm -13 "$HOME/before" - | tail -1)
  test -n "$alert"
  xdotool windowfocus "$alert" key Escape sleep .3
  xdotool windowfocus "$win" sleep .2 key ctrl+a
  xdotool type "$HOME/keep"
  xdotool key alt+d sleep .3
  if [ -n "${SHOT:-}" ]; then import -window "$win" "$SHOT-command.png"; fi
  xdotool key Return
  wait_copy "$HOME/docs/note.txt" "$HOME/opened"
  app=$(basename "$XDG_DATA_HOME"/applications/userapp-keep-*.desktop)
  grep -Fx "text/plain=$app" "$XDG_CONFIG_HOME/mimeapps.list"
  # It is now the default application for the next file.
  rm "$HOME/opened"
  echo second > "$HOME/docs/note.txt"
  xdotool windowfocus "$explorer" sleep .6 key F5 sleep .5 key Home Return
  wait_copy "$HOME/docs/note.txt" "$HOME/opened"
  xdotool key ctrl+q
  wait "$pid"
  trap - EXIT
  echo "Custom command opened the file"
'
