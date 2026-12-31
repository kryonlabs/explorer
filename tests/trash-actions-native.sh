#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 74 sh -ec '
  . tests/desktop-waits.inc
  export LC_ALL=en_US.UTF-8
  click_action() {
    point=$(wait_word "$1" tail 11)
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+5)) click 1 sleep .6
  }
  # Compare permanent removal prompts and the two actions shown in Trash.
  echo keep > "$HOME/keep.txt"
  gio trash "$HOME/keep.txt"
  gio list trash:/// | grep -Fx keep.txt
  thunar trash:/// & reference=$!
  win=$(timeout 10 xdotool search --sync --onlyvisible --name "Trash - Thunar" | head -1)
  test -n "$win"
  xdotool windowfocus "$win" sleep 1.2
  wait_word keep.txt head 11
  for key in Delete shift+Delete; do
    xdotool key ctrl+a sleep .4 key "$key"
    prompt=$(timeout 6 xdotool search --sync --onlyvisible --name "^Attention$" | head -1)
    test -n "$prompt"
    xdotool windowfocus "$prompt" sleep .35
    import -window "$prompt" png:- | convert - -resize 215% png:- |
      tesseract stdin stdout --psm 6 2>/dev/null | grep -i "permanently delete"
    xdotool key Escape sleep .4 windowfocus "$win"
    grep -qx keep "$XDG_DATA_HOME/Trash/files/keep.txt"
  done
  click_action Empty
  for attempt in $(seq 1 30); do
    prompt=$(xdotool search --onlyvisible --class Thunar | grep -vx "$win" | head -1)
    if [ -n "$prompt" ]; then break; fi
    sleep .1
  done
  test -n "$prompt"
  xdotool getwindowname "$prompt"
  xdotool windowfocus "$prompt" sleep .35
  import -window "$prompt" png:- | convert - -resize 215% png:- |
    tesseract stdin stdout --psm 6 2>/dev/null | grep -i "Empty Trash"
  xdotool key Escape sleep .5 windowfocus "$win" key ctrl+a sleep .4
  grep -qx keep "$XDG_DATA_HOME/Trash/files/keep.txt"
  click_action Restore
  wait_absent "$XDG_DATA_HOME/Trash/files/keep.txt"
  grep -qx keep "$HOME/keep.txt"
  thunar -q
  wait "$reference"
  echo "Thunar confirmed both shortcuts, cancelled Empty Trash and restored the selection"

  root="$ZX_NAMESPACE_ROOT"
  trash="$root/.Trash-$(id -u)"
  mkdir "$root/Documents"
  echo alpha > "$root/Documents/alpha.txt"
  echo zulu > "$root/Documents/zulu.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Documents & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 10 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  test -n "$win"
  wait_folder Documents
  xdotool windowfocus "$win" sleep .6 key ctrl+a sleep .3 key Delete sleep .8
  grep -qx alpha "$trash/files/alpha.txt"
  grep -qx zulu "$trash/files/zulu.txt"
  xdotool key F3 sleep .5 key ctrl+l sleep .35 key ctrl+a type trash:///
  xdotool key Return sleep 1
  for key in Delete shift+Delete; do
    xdotool key ctrl+a sleep .35 key "$key" sleep .45
    wait_word permanently tail 11
    xdotool key Escape sleep .4
    grep -qx alpha "$trash/files/alpha.txt"
    grep -qx zulu "$trash/files/zulu.txt"
    test -f "$trash/info/alpha.txt.trashinfo"
  done
  # Choose a single item, switch focus, then use the action on the other side.
  xdotool key Home sleep .4 key F6 sleep .4
  wait_folder Documents
  click_action Restore
  grep -qx alpha "$root/Documents/alpha.txt"
  test ! -e "$trash/info/alpha.txt.trashinfo"
  grep -qx zulu "$trash/files/zulu.txt"
  click_action Empty
  wait_word permanently tail 11
  xdotool key Escape sleep .4
  grep -qx zulu "$trash/files/zulu.txt"
  click_action Empty
  wait_word permanently tail 11
  xdotool key Tab sleep .25 key Return
  wait_absent "$trash/files/zulu.txt"
  test ! -e "$trash/info/zulu.txt.trashinfo"
  grep -qx alpha "$root/Documents/alpha.txt"
  echo "Explorer confirmed both shortcuts, restored from the inactive pane and emptied only Trash"
'
