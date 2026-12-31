#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 75 sh -ec '
  . tests/desktop-waits.inc
  mkdir -p "$ZX_NAMESPACE_ROOT/Desktop" "$ZX_NAMESPACE_ROOT/Documents" "$ZX_NAMESPACE_ROOT/Atlas" "$ZX_NAMESPACE_ROOT/Bravo" "$ZX_NAMESPACE_ROOT/Charlie"
  thunar "$ZX_NAMESPACE_ROOT/Atlas" &
  win=$(timeout 10 xdotool search --sync --onlyvisible --name "Atlas - Thunar" | head -1)
  xdotool windowfocus "$win" sleep .75 key --delay 230 alt+e e sleep .7
  win=$(timeout 6 xdotool search --sync --onlyvisible --name "Thunar Preferences" | head -1)
  xdotool windowfocus "$win" mousemove --window "$win" 120 25 click 1 sleep .6
  for pair in shortcuts:98 tree:204; do
    xdotool mousemove --window "$win" 477 "${pair#*:}" click 1 sleep .3 key Home Return sleep .35
    for pixels in 24 32 48 64 96 128 160 192 256 512 1024; do
      xdotool key Down sleep .22
      xfconf-query -c thunar -p /${pair%:*}-icon-size | grep -Fx "THUNAR_ICON_SIZE_$pixels"
    done
    xdotool key Home sleep .25
  done
  thunar -q
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /Atlas & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    wait_folder Atlas
    xdotool windowfocus "$win" windowsize "$win" 1100 830 sleep 1.1
  }
  close() { xdotool key ctrl+q; wait "$pid"; trap - EXIT; }
  labels() {
    words=$(import -window "$win" png:- | convert - +repage -crop 324x740+0+65 +repage -resize 250% -threshold 65% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12)
    echo "$words"
  }
  row() {
    y=$(echo "$words" | grep -iw "$1" | head -1 | cut -f2)
    test -n "$y" || exit 1
    echo $((y*2/5+65))
  }
  launch
  close
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"sidebar-width\",1,0,\"340\"),(\"main\",\"preferences\",1,0,json_object(\"placeSize\",96,\"treeSize\",64,\"tree\",json(\"true\"),\"places\",json(\"[false,true,true,false,false,false,false,false,false]\")))"
  launch
  labels
  desktop=$(row Desktop)
  documents=$(row Documents)
  bravo=$(row Bravo)
  charlie=$(row Charlie)
  test $((documents-desktop)) -ge 96
  test $((charlie-bravo)) -ge 64
  xdotool mousemove --window "$win" 180 $((bravo+5)) click 1 sleep .4
  wait_folder Bravo
  close
  # Keep Desktop first when a single icon exceeds the viewport.
  sqlite3 "$db" "update app_state set text=json_set(text,\"\$.placeSize\",1024,\"\$.hiddenDevices\",json_array(\"computer:///\")) where key=\"preferences\""
  launch
  # Scroll to the right edge of a row wider than the pane, then use its name.
  xdotool mousemove --window "$win" 190 305 keydown Shift_L click --repeat 25 --delay 45 5 keyup Shift_L sleep .6
  labels
  desktop=$(row Desktop)
  test "$desktop" -gt 565
  xdotool mousemove --window "$win" 230 $((desktop+5)) click 1 sleep .4
  wait_folder Desktop
  close
'
