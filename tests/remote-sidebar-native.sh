#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=C.UTF-8
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  . tests/desktop-waits.inc
  "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" mousemove --window "$win" 800 500 sleep 2 key --delay 180 ctrl+a ctrl+shift+d
  wait_copy "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  # As in Thunar, the share immediately follows Browse Network. Neither
  # shortcut is active in a child folder. Opening the root selects its row.
  point=$(wait_word Browse head 6 exact 164x470+0+70)
  set -- $point
  browse=$((70+$2/2+6))
  root=$((browse+26))
  color() {
    import -window "$win" -crop "1x1+5+$1" +repage png:- | convert - -depth 8 -format "%[hex:p{0,0}]" info:
  }
  test "$(color "$browse")" != 3584E4
  test "$(color "$root")" != 3584E4
  xdotool mousemove --window "$win" 48 "$root" click 1 sleep 1.2
  test "$(color "$root")" = 3584E4
  gio mount -l | grep -F "$ZX_DAV"
  # Exercise only the isolated loopback mount, which offers Unmount.
  xdotool mousemove --window "$win" 151 "$root" click 1 sleep 1.5
  if gio mount -l | grep -F "$ZX_DAV"; then exit 1; fi
  test "$(color "$root")" != 3584E4
  test "$(color 138)" = 3584E4
'
