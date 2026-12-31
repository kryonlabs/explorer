#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 40 sh -ec '
  mkdir "$ZX_NAMESPACE_ROOT/Notebook"
  launch() {
    build/explorer /Notebook & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1.5
  }
  position() {
    # Normalize light text on the active row using its clear right margin.
    import -window "$win" png:- | convert - -crop 169x510+0+72 +repage -fx "p{140,j}.r<0.5?1-u.r:u.r" -resize 250% "$HOME/sidebar.png" >/dev/null
    tesseract "$HOME/sidebar.png" stdout --psm 6 tsv 2>/dev/null | grep -iw "$1" | head -1 | cut -f8
  }
  menu() {
    y=$(position "$1")
    test -n "$y"
    xdotool mousemove --window "$win" 55 $((y*2/5+78)) click 3 sleep .5
  }
  launch
  xdotool key ctrl+d sleep .6
  menu Notebook
  xdotool key --delay 150 End Up Return sleep .6
  test -z "$(position Notebook)"
  xdotool key ctrl+q
  wait "$pid"
  launch
  test -z "$(position Notebook)"
  menu Bookmarks
  xdotool key --delay 150 Home Return sleep .6
  test -n "$(position Notebook)"
  kill "$pid"
'
