#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 85 sh -ec '
  . tests/desktop-waits.inc
  mkdir -p "$ZX_NAMESPACE_ROOT/Layouts/Alpha" "$ZX_NAMESPACE_ROOT/Layouts/Bravo" "$ZX_NAMESPACE_ROOT/Layouts/Charlie"
  keys() { xdotool windowfocus "$win" key --delay 200 "$@" sleep .55; }
  # Check the rendered layout, including the original tab after switching back.
  layout() {
    echo "Checking $title $1"
    for psm in 11 6 11 6; do
      words=$(import -window "$win" png:- | convert - +repage -crop 755x285+190+68 +repage -resize 225% png:- | tesseract stdin stdout --psm "$psm" tsv 2>/dev/null | grep "^5" | cut -f7,8,12)
      if [ "$1" = list ]; then
        if echo "$words" | grep -iw Size; then return 0; fi
      else
        # Alpha carries a focus outline which OCR merges into its bounding box.
        rows=$(echo "$words" | grep -iwE "Bravo|Charlie" | cut -f2 | sort -n)
        if [ "$(echo "$rows" | wc -l)" -ge 2 ] && ! echo "$words" | grep -iwq Size; then
          span=$(( $(echo "$rows" | tail -1) - $(echo "$rows" | head -1) ))
          if [ "$1" = icons ] && [ "$span" -lt 10 ]; then return 0; fi
          if [ "$1" = compact ] && [ "$span" -gt 25 ]; then return 0; fi
        fi
      fi
      sleep .3
    done
    echo "$words" >&2
    return 1
  }
  verify() {
    xdotool windowfocus "$win" windowsize "$win" 960 640 mousemove --window "$win" 810 440 sleep .8
    layout list
    keys ctrl+1 ctrl+t
    layout icons
    keys ctrl+3
    layout compact
    keys ctrl+Page_Up
    layout icons
    keys ctrl+Page_Down
    layout compact
    original=$win
    keys ctrl+n
    for attempt in $(seq 1 30); do
      win=$(xdotool search --onlyvisible --name "${title##* }" | grep -vx "$original" | head -1)
      test -z "$win" || break
      sleep .15
    done
    test -n "$win"
    xdotool windowfocus "$win" windowsize "$win" 960 640 sleep .8
    layout list
    xdotool key ctrl+w sleep .3
    win=$original
    keys ctrl+w
  }
  title="Layouts - Thunar"
  xfconf-query -c thunar -p /default-view --create -t string -s ThunarDetailsView
  xfconf-query -c thunar -p /misc-directory-specific-settings --create -t bool -s false
  thunar "$ZX_NAMESPACE_ROOT/Layouts" &
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "$title" | head -1)
  verify
  thunar -q
  title="Layouts — File Manager"
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /Layouts & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    wait_folder Layouts
    xdotool windowfocus "$win" windowsize "$win" 960 640 sleep .8
  }
  launch
  keys alt+e e
  wait_word Preferences head 11
  xdotool mousemove --window "$win" 386 144 click 1 sleep .4
  # Disable per-folder settings and cycle the window default to Details.
  point=$(wait_word Default head 6)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+50)) $(($2/2-34)) click 1 sleep .4 \
    mousemove --window "$win" $(($1/2+50)) $(($2/2+6)) click --repeat 2 --delay 300 1 sleep .4 key Escape sleep .5
  layout icons
  sqlite3 "$XDG_DATA_HOME/ziran/explorer/data.db" "select json_extract(text,\"\$.remember\"),json_extract(text,\"\$.defaultView\") from app_state where key=\"preferences\"" | grep -Fx "0|list"
  keys ctrl+q
  wait "$pid"
  trap - EXIT
  launch
  verify
  keys ctrl+q
  wait "$pid"
  trap - EXIT
  echo "Window and tab layouts passed"
'
