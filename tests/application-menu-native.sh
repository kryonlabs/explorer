#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 88 sh -ec '
  . tests/desktop-waits.inc
  mkdir -p "$XDG_CONFIG_HOME/Thunar" "$ZX_NAMESPACE_ROOT/Files"
  cat > "$XDG_CONFIG_HOME/Thunar/accels.scm" <<EOF
(gtk_accel_path "<Actions>/Thunarwindow/menu" "F8")
EOF
  # Walk from File into Help without the regular menu bar.
  about() {
    xdotool key --delay 190 F8 Home Right Left End Right End Return sleep .6
  }
  thunar "$ZX_NAMESPACE_ROOT/Files" &
  win=$(timeout 15 xdotool search --sync --onlyvisible --name "Files - Thunar" | head -1)
  test -n "$win"
  xdotool windowfocus "$win" sleep .8 key ctrl+m sleep .4
  about
  info=$(timeout 5 xdotool search --sync --onlyvisible --name "[Aa]bout Thunar" | head -1)
  xdotool getwindowname "$info" | grep -i "about Thunar"
  xdotool windowfocus "$info" key Escape
  thunar -q
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /Files & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    wait_folder Files
    xdotool windowfocus "$win" sleep .7
  }
  close() { xdotool key ctrl+q; wait "$pid"; trap - EXIT; }
  launch
  close
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"shortcuts\",1,0,json_object(\"menu.application\",\"F8\")); insert or replace into app_state values(\"main\",\"preferences\",1,0,json_object(\"menubar\",json(\"false\"),\"locationBar\",\"hidden\"))"
  launch
  about
  wait_word portable head 11
  xdotool key Escape sleep .4
  create() {
    if [ "$#" -gt 0 ]; then xdotool key --delay 160 "$@"; fi
    xdotool sleep .45 key ctrl+a type "$name"
    xdotool key Return
    wait_created "$ZX_NAMESPACE_ROOT/Files/$name"
    echo "Created $name"
  }
  xdotool key --delay 170 F8 Home Down Right Escape sleep .35
  name=from-file
  create F10 f
  xdotool windowsize "$win" 425 490 sleep .45
  name=from-compact-menu
  create F8 Home Right Left Right f
  mkdir -p "$ZX_NAMESPACE_ROOT/Templates/Letters"
  echo nested > "$ZX_NAMESPACE_ROOT/Templates/Letters/Form.txt"
  xdotool key --delay 200 F8 Home Right d Home Right Left Right Return sleep .5
  xdotool key ctrl+a type Compact.txt
  xdotool key Return
  wait_copy "$ZX_NAMESPACE_ROOT/Templates/Letters/Form.txt" "$ZX_NAMESPACE_ROOT/Files/Compact.txt"
  close
  # Place Menu at the far right. Moving across the same row must reach
  # New Tab without shifting the categories away from the pointer.
  tools=""
  for id in Back Forward Up Home Reload Search Icons "Detailed list"; do
    tools="$tools,json_object(\"id\",\"$id\",\"visible\",json(\"false\"))"
  done
  for id in Location Menu; do
    tools="$tools,json_object(\"id\",\"$id\",\"visible\",json(\"true\"))"
  done
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"toolbar\",1,0,json_array(${tools#,})); insert or replace into app_state values(\"main\",\"preferences\",1,0,json_object(\"menubar\",json(\"false\"),\"locationBar\",\"entry\"))"
  launch
  xdotool windowsize "$win" 960 640 sleep .5 mousemove --window "$win" 935 21 click 1 sleep .45
  xdotool mousemove --window "$win" 911 57 sleep .45 mousemove --window "$win" 560 57 click 1
  # Close the new tab and confirm the original window still handles input.
  xdotool key ctrl+w sleep .4
  wait_folder Files
  name=from-pointer
  create ctrl+shift+n
  close
'
