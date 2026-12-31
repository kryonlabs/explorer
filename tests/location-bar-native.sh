#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 62 sh -ec '
  . tests/desktop-waits.inc
  export LC_ALL=en_US.UTF-8
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/Section/Inside" "$XDG_CONFIG_HOME/Thunar"
  # Both actions are initially unbound in Thunar and Explorer.
  printf "(gtk_accel_path \"<Actions>/ThunarWindow/view-location-selector-buttons\" \"F7\")\n(gtk_accel_path \"<Actions>/ThunarWindow/view-location-selector-entry\" \"F8\")\n" > "$XDG_CONFIG_HOME/Thunar/accels.scm"
  places_y() {
    for attempt in 1 2 3; do
      y=$(import -window "$win" png:- | convert - +repage -crop 170x145+0+0 +repage -resize 200% png:- |
        tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep -i Places | head -1 | cut -f8)
      if [ -n "$y" ]; then echo "$y"; return; fi
      sleep .25
    done
    echo "Places heading was not found" >&2
    exit 1
  }
  check_hidden() {
    # A title change may precede the first paint of the destination folder.
    for frame in 1 2 3 4 5 6; do
      current=$(places_y)
      if [ "$current" = "$hidden" ]; then return 0; fi
      sleep .2
    done
    echo "$app Places stayed at $current, expected $hidden" >&2
    exit 1
  }
  check_visible() {
    current=$(places_y)
    # The text field and the path buttons can have different heights.
    # Compare with the space occupied by the file view when the row is hidden.
    echo "$app Places $current (hidden $hidden)"
    test $((current-hidden)) -gt 40
  }
  check_mode() {
    xdotool key "$1" sleep .45
    if [ "$app" = Thunar ]; then
      actual=$(xfconf-query -c thunar -p /last-location-bar)
      test "$actual" = "$2"
    else
      actual=$(sqlite3 "$db" "select json_extract(text, \"\$.locationBar\") from app_state where key=\"preferences\"")
      test "$actual" = "$3"
    fi
    echo "$app $1 $actual"
  }
  compare() {
    xdotool windowfocus "$win" sleep 1
    check_mode F7 ThunarLocationButtons buttons
    visible=$(places_y)
    check_mode F7 void hidden
    hidden=$(places_y)
    test $((visible-hidden)) -gt 40
    for key in ctrl+l slash; do
      echo "$app editing with $key"
      xdotool key "$key" sleep .45
      check_visible
      xdotool key Escape sleep .4
      check_hidden
    done
    xdotool key ctrl+l sleep .4 key ctrl+a type --delay 35 "$1"
    xdotool key Return
    for attempt in $(seq 1 40); do
      title=$(xdotool getwindowname "$win")
      case "$title" in "Section "*) break ;; esac
      sleep .1
    done
    echo "$title" | grep "^Section "
    check_hidden
    check_mode F8 ThunarLocationEntry entry
    check_visible
    check_mode F8 void hidden
    check_hidden
  }
  app=Thunar
  thunar "$root/Section/Inside" &
  win=$(xdotool search --sync --onlyvisible --name "Inside - Thunar" | head -1)
  compare "$root/Section"
  thunar -q
  app=Explorer
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /Section/Inside & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 10 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    wait_folder Inside
    xdotool windowfocus "$win" sleep .6
  }
  close() { xdotool key ctrl+q; wait "$pid"; trap - EXIT; }
  launch
  close
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"shortcuts\",1,0,json_object(\"menu.3.pathbar\",\"F7\",\"menu.3.entry\",\"F8\"))"
  launch
  compare /Section
  close
  launch
  check_hidden
  check_mode F7 ThunarLocationButtons buttons
  check_visible
  close
'
