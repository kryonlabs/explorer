#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  . tests/desktop-waits.inc
  convert -size 768x192 xc:teal "$HOME/share/Documents/zzz.png"
  "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  wait_preview() {
    pattern=$1
    shift
    for attempt in 1 2 3 4 5; do
      text=$(import -window "$win" png:- | convert - +repage "$@" -resize 220% png:- | tesseract stdin stdout --psm 11 2>/dev/null)
      if printf "%s\n" "$text" | grep -i "$pattern"; then return 0; fi
      sleep .25
    done
    echo "$text" >&2
    return 1
  }
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1.5 key Home sleep .4 key F12 sleep 1
  wait_preview "from WebDAV"
  xdotool key ctrl+p sleep .6
  wait_preview "from WebDAV" -crop 680x640+0+0
  xdotool key Escape sleep .4 key End sleep 1
  wait_preview "768.*192"
  toggle_dimensions
  check_status "zzz.png.*768.*192"
  xdotool key ctrl+p sleep .6
  import -window "$win" png:- | convert - -crop 680x640+0+0 -format %c histogram:info:- | grep -i "#008080"
  test -z "$(ls -A "$HOME/Downloads")"
  xdotool key Escape sleep .3 key Home sleep .4 key ctrl+shift+d sleep 1
  wait_copy "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
