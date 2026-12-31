#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 100 sh -ec '
  . tests/desktop-waits.inc
  choose() {
    point=$(wait_word "$1" head "${2:-11}")
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+6)) click 1 sleep .4
  }
  picture() {
    import -window "$win" png:- | convert - +repage -crop "$1" +repage -format "%k %#" info:-
  }
  # Confirm the toolbar editor and sidebar preference in Thunar itself.
  mkdir -p "$XDG_CONFIG_HOME/Thunar" "$ZX_NAMESPACE_ROOT/Documents" "$ZX_NAMESPACE_ROOT/Evergreen"
  echo "(gtk_accel_path \"<Actions>/ThunarWindow/view-configure-toolbar\" \"F7\")" > "$XDG_CONFIG_HOME/Thunar/accels.scm"
  xfconf-query -c thunar -p /misc-symbolic-icons-in-sidepane --create -t bool -s false
  xfconf-query -c thunar -p /misc-symbolic-icons-in-toolbar --create -t bool -s false
  thunar "$ZX_NAMESPACE_ROOT/Documents" &
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "Documents - Thunar" | head -1)
  xdotool windowfocus "$win" windowsize "$win" 960 640 mousemove --window "$win" 560 310 sleep 1.3
  before=$(picture 36x178+1+70)
  xfconf-query -c thunar -p /misc-symbolic-icons-in-sidepane -s true
  sleep 1
  test "$before" != "$(picture 36x178+1+70)"
  xfconf-query -c thunar -p /misc-symbolic-icons-in-sidepane -s false
  sleep 1
  test "$before" = "$(picture 36x178+1+70)"
  xdotool key F7 sleep .6
  win=$(timeout 6 xdotool search --sync --onlyvisible --name "Configure the Toolbar" | head -1)
  choose Symbolic
  xfconf-query -c thunar -p /misc-symbolic-icons-in-toolbar | grep -Fx true
  thunar -q
  rest() { xdotool mousemove --window "$win" 560 310 sleep .85; }
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /Documents & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    wait_folder Documents
    xdotool windowfocus "$win" windowsize "$win" 960 640 sleep .7
    rest
  }
  close() { xdotool key ctrl+q; wait "$pid"; trap - EXIT; }
  toolbar() { xdotool key --delay 185 alt+v t sleep .4; choose "$1"; choose "$2"; rest; }
  side() {
    xdotool key --delay 185 alt+e e sleep .4
    choose Display
    # The icon preference is the row immediately below the date format.
    point=$(wait_word Date head 6)
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+40)) $(($2/2+45)) click 1 sleep .4 key Escape
    rest
  }
  settings() {
    sqlite3 "$XDG_DATA_HOME/ziran/explorer/data.db" "select json_extract(text,\"\$.symbolicToolbar\"),json_extract(text,\"\$.symbolicSidebar\") from app_state where key=\"preferences\"" | grep -Fx "$1"
  }
  bar() { picture 140x29+6+33; }
  places() { picture 34x168+2+103; }
  branch() {
    point=$(wait_word Evergreen head 6)
    set -- $point
    picture "20x20+$(($1/2-23))+$(($2/2-5))"
  }
  launch
  # Check both halves so a baseline offset cannot clip the navigation icons.
  check_icons() {
    for x in 11 47 83 119; do
      for y in 38 49; do
        icon=$(picture "22x11+$x+$y")
        test "${icon%% *}" -gt 3
      done
    done
  }
  check_icons
  original=$(bar)
  regular=$(places)
  xdotool key --delay 185 alt+v t sleep .4
  choose Symbolic
  settings "1|0"
  xdotool key Escape
  rest
  settings "1|0"
  symbolic=$(bar)
  test "$original" != "$symbolic"
  test "$regular" = "$(places)"
  check_icons
  side
  settings "1|1"
  sidebar=$(places)
  test "$sidebar" != "$regular"
  test "$symbolic" = "$(bar)"
  xdotool key ctrl+e sleep .8
  tree=$(branch)
  test "${tree%% *}" -gt 3
  xdotool key ctrl+b sleep .5
  close
  launch
  test "$symbolic" = "$(bar)"
  test "$sidebar" = "$(places)"
  toolbar Default Close
  settings "1|1"
  toolbar Symbolic Close
  settings "0|1"
  test "$original" = "$(bar)"
  test "$sidebar" = "$(places)"
  side
  settings "0|0"
  test "$regular" = "$(places)"
  xdotool key ctrl+e sleep .8
  test "$tree" != "$(branch)"
  close
  echo "Independent toolbar, Places and tree icon checks passed"
'
