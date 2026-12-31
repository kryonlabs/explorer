#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
for pair in F7:F8 F13:F15; do
  export parent_key=${pair%:*} desktop_key=${pair#*:}
  ../../ziran/ziran/tools/private-app timeout 80 sh -ec '
  . tests/desktop-waits.inc
  # Give high function keys dedicated keycodes before either toolkit reads XKB.
  if [ "$parent_key" = F13 ]; then xmodmap -e "keycode 191 = F13" -e "keycode 193 = F15"; fi
  mkdir -p "$HOME/Outer/Inside" "$HOME/Desktop" "$XDG_CONFIG_HOME/Thunar"
  cat > "$XDG_CONFIG_HOME/Thunar/accels.scm" <<EOF
(gtk_accel_path "<Actions>/ThunarWindow/open-parent" "<Primary>${parent_key}")
(gtk_accel_path "<Actions>/ThunarWindow/open-home" "<Alt>j")
(gtk_accel_path "<Actions>/ThunarWindow/open-desktop" "<Shift>${desktop_key}")
EOF
  check_key() {
    xdotool key "$1" sleep .4
    for attempt in $(seq 1 40); do
      title=$(xdotool getwindowname "$win")
      case "$title" in
        "$2 - Thunar"|"$2 — File Manager") echo "$1 → $title"; return ;;
      esac
      sleep .1
    done
    echo "Expected $2 after $1, got $title" >&2
    exit 1
  }
  compare() {
    xdotool windowfocus "$win" sleep .8
    check_key alt+Up Inside
    check_key ctrl+${parent_key} Outer
    check_key alt+j home
    check_key shift+${desktop_key} Desktop
  }
  thunar "$HOME/Outer/Inside" & thunar_pid=$!
  win=$(timeout 15 xdotool search --sync --onlyvisible --name "Inside - Thunar" | head -1)
  test -n "$win"
  compare
  thunar -q
  wait "$thunar_pid"

  export ZX_NAMESPACE_HOME=/home
  mkdir -p "$ZX_NAMESPACE_ROOT/home/Outer/Inside" "$ZX_NAMESPACE_ROOT/home/Desktop"
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /home/Outer/Inside & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    wait_folder Inside
    xdotool windowfocus "$win" sleep .6
  }
  close() { xdotool key ctrl+q; wait "$pid"; trap - EXIT; }
  click_word() {
    point=$(wait_word "$1")
    set -- $point "${2:-0}"
    xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+6+$3)) click 1 sleep .3
  }
  assign() {
    xdotool key ctrl+a type "$1"
    xdotool sleep .4 key Tab sleep .2
    # Desktop is below Create links on Desktop in the filtered list.
    if [ "$1" = Desktop ]; then xdotool key Tab sleep .2; fi
    xdotool key "$2" sleep .35
  }
  launch
  xdotool key alt+e
  click_word Keyboard
  click_word Rename -36
  assign "Open parent" ctrl+${parent_key}
  xdotool key shift+Tab sleep .25
  # Filtering by the old shortcut must keep the field focused after the edit.
  assign "Alt+Home" alt+j
  xdotool key shift+Tab sleep .25
  assign Desktop shift+${desktop_key}
  click_word Save
  close
  sqlite3 "$XDG_DATA_HOME/ziran/explorer/data.db" "select text from app_state where key=\"shortcuts\""
  launch
  compare
  close
'
done
