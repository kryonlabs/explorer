#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" XDG_CACHE_HOME="$temp/cache" XDG_RUNTIME_DIR="$temp/run"
mkdir -m 700 "$XDG_RUNTIME_DIR"
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 55 sh -ec '
  . tests/desktop-waits.inc
  # Custom actions need the full Linux root.
  folder="$HOME/Actions"
  mkdir -p "$folder/Selected" "$folder/Other"
  export ZX_NAMESPACE_ROOT=/ RECORD="$HOME/record"
  printf "#!/bin/sh\npwd > \"%s\"\nprintf \"%%s\\\\n\" \"\$@\" >> \"%s\"\n" "$RECORD" "$RECORD" > "$HOME/probe"
  chmod +x "$HOME/probe"
  # Select a child first. The button must still act on the current folder.
  check() {
    for attempt in $(seq 1 30); do test ! -s "$RECORD" || break; sleep .1; done
    sleep .1
    printf "%s\n%s\n" "$folder" "$folder" | cmp - "$RECORD"
    rm "$RECORD"
  }
  # File actions receive the selected child. GTK menus use a separate window.
  file_action() {
    xdotool mousemove --window "$win" 870 550 key --delay 230 Home alt+f sleep .6
    words=$(import -window root -crop 310x620+0+0 png:- | convert - +repage -resize 250% png:- |
      tesseract stdin stdout --psm 11 tsv 2>/dev/null | cut -f7,8,12)
    point=$(echo "$words" | grep -iw "$1" | head -1)
    test -n "$point" || { echo "$words"; exit 1; }
    set -- $point
    xdotool mousemove $((2*$1/5+7)) $((2*$2/5+6)) click 1
    for attempt in $(seq 1 30); do test ! -s "$RECORD" || break; sleep .1; done
    tail -1 "$RECORD" | grep -Fx "$folder/Other"
    rm "$RECORD"
  }
  mkdir -p "$XDG_CONFIG_HOME/Thunar"
  echo "<?xml version=\"1.0\" encoding=\"UTF-8\"?><actions><action><icon>utilities-terminal</icon><name>Zebra Folder</name><unique-id>5-1</unique-id><command>$HOME/probe %F</command><description>Inspect</description><patterns>*</patterns><directories/></action></actions>" > "$XDG_CONFIG_HOME/Thunar/uca.xml"
  xfconf-query -c thunar -p /last-toolbar-items --create -t string -s "uca-action-5-1:1,menu:0,back:0,forward:0,open-parent:0,open-home:0,location-bar:1"
  thunar "$folder" &
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "Actions - Thunar" | head -1)
  xdotool windowfocus "$win" windowsize "$win" 960 640 sleep 1 key Home sleep .3
  if [ -n "${SHOT:-}" ]; then import -window "$win" "$SHOT-thunar.png"; fi
  xdotool mousemove --window "$win" 20 48 click 1
  check
  file_action Zebra
  thunar -q
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" "$folder" & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" windowsize "$win" 960 640 sleep 1
  }
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  launch
  xdotool key ctrl+q; wait "$pid"
  # An action saved before buttons existed has no identifier.
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"actions\",1,0,json_array(json_object(\"name\",\"Probe Folder\",\"command\",\"$HOME/probe %F\",\"patterns\",\"*\",\"types\",\"Folder\",\"range\",\"\",\"icon\",\"utilities-terminal\")))"
  launch
  # Show the action at the end of the list.
  xdotool mousemove --window "$win" 130 48 click 3 sleep .6
  xdotool mousemove --window "$win" 480 400 click --repeat 40 --delay 25 5 sleep .6
  point=$(wait_word Probe tail 11)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+5)) click 1 sleep .2 key space sleep .4
  if [ -n "${SHOT:-}" ]; then import -window "$win" "$SHOT-editor.png"; fi
  point=$(wait_word Close tail 11)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+5)) click 1 sleep .5
  sqlite3 "$db" "select each.value from app_state, json_each(app_state.text) each where app_state.key=\"toolbar\" and each.value like \"%action:%\"" | grep -F "\"visible\":true"
  xdotool key ctrl+q; wait "$pid"
  launch
  xdotool key Home sleep .3
  if [ -n "${SHOT:-}" ]; then import -window "$win" "$SHOT-explorer.png"; fi
  xdotool mousemove --window "$win" "${BUTTON:-938}" 48 click 1
  check
  file_action Zebra
  file_action Probe
  # Send To and Thunarx use the same desktop provider session. Switch
  # branches, then invoke the installed Zebra action on the selected child.
  xdotool mousemove --window "$win" 870 550 key --delay 240 Home alt+f s Left z Return sleep .6
  tail -1 "$RECORD" | grep -Fx "$folder/Other"
  rm "$RECORD"
  # With no selection the folder provider receives the current directory.
  xdotool key --delay 240 Escape alt+f z Return sleep .6
  tail -1 "$RECORD" | grep -Fx "$folder"
  xdotool key ctrl+q; wait "$pid"
  trap - EXIT
  echo "Toolbar actions run on the current folder"
'
