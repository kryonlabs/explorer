#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 75 sh -ec '
  . tests/desktop-waits.inc
  export LC_ALL=en_US.UTF-8
  folder="$ZX_NAMESPACE_ROOT/Pictures"
  mkdir "$folder"
  convert -size 714x283 xc:teal "$folder/photo.png"
  check_hidden() {
    check_status "photo.png" | tee /dev/stderr | grep -Ev "714.*283|353.*128"
  }
  # Thunar reads image size separately from its thumbnail visibility setting.
  xfconf-query -c thunar -p /misc-thumbnail-mode --create -t string -s THUNAR_THUMBNAIL_MODE_NEVER
  thunar "$folder" &
  win=$(timeout 15 xdotool search --sync --onlyvisible --name "Pictures - Thunar" | head -1)
  test -n "$win"
  xdotool windowfocus "$win" sleep 1.2 key Home sleep .6
  check_hidden
  for value in true false; do
    xfconf-query -c thunar -p /misc-image-size-in-statusbar --create -t bool -s "$value"
    xdotool key ctrl+shift+a sleep .3 key ctrl+a sleep .7
    if [ "$value" = true ]; then check_status "photo.png.*714.*283"; else check_hidden; fi
  done
  thunar -q
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /Pictures & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 15 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    wait_folder Pictures
    xdotool windowfocus "$win" sleep .8 key Home sleep .5
  }
  close() { xdotool key ctrl+q; wait "$pid"; trap - EXIT; }
  launch
  check_hidden
  close
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"preferences\",1,0,json_object(\"thumbnails\",json(\"false\")))"
  launch
  check_hidden
  toggle_dimensions
  check_status "photo.png.*714.*283"
  if import -window "$win" png:- | convert - -format %c histogram:info:- | grep -i "#008080"; then exit 1; fi
  close
  launch
  check_status "photo.png.*714.*283"
  convert -size 353x128 xc:red "$folder/new.png"
  mv "$folder/new.png" "$folder/photo.png"
  xdotool key F5 sleep .7 key Home sleep .4
  check_status "photo.png.*353.*128"
  toggle_dimensions
  check_hidden
  close
'
