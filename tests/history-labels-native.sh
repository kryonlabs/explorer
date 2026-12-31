#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 70 sh -ec '
  . tests/desktop-waits.inc
  export LC_ALL=en_US.UTF-8 OMP_THREAD_LIMIT=1
  root="$ZX_NAMESPACE_ROOT"
  check_label() {
    xdotool mousemove --window "$win" 470 220 key alt+e sleep .4
    if [ "$app" = Thunar ]; then
      # Thunar describes the focused action in the status bar.
      xdotool key Home sleep .3
    fi
    for attempt in 1 2 3; do
      if [ "$app" = Explorer ]; then
        text=$(history_labels)
      else
        text=$(import -window root png:- | convert - +repage -crop 900x660+0+0 +repage -resize 175% png:- |
          tesseract stdin stdout --psm 11 2>/dev/null)
      fi
      if printf "%s\n" "$text" | grep -Ei "$1.*$2.*$3 (file|item)"; then
        xdotool key Escape sleep .3
        return
      fi
    done
    printf "%s\n" "$text" >&2
    exit 1
  }
  check_history() {
    xdotool windowfocus "$win" sleep 1.2 key Home sleep .3 key F2 sleep .5 key ctrl+a type renamed.txt
    xdotool key Return sleep .7
    grep -qx first "$docs/renamed.txt"
    check_label Undo Rename 1
    xdotool key ctrl+z sleep .8
    grep -qx first "$docs/first.txt"
    check_label Redo Rename 1
    xdotool key ctrl+a sleep .3 key ctrl+c sleep .4 key ctrl+l sleep .4 key ctrl+a type "$1"
    xdotool key Return sleep .9 key ctrl+v sleep 1.2
    cmp "$docs/first.txt" "$root/$2/first.txt"
    cmp "$docs/second.txt" "$root/$2/second.txt"
    check_label Undo Copy 2
  }
  docs="$root/Documents"
  mkdir "$docs" "$root/Reference" "$root/Explorer"
  echo first > "$docs/first.txt"
  echo second > "$docs/second.txt"
  app=Thunar
  thunar "$docs" &
  win=$(xdotool search --sync --onlyvisible --name "Documents - Thunar" | head -1)
  xdotool windowsize "$win" 900 640
  check_history "$root/Reference" Reference
  thunar -q
  app=Explorer
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Documents & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 10 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  wait_folder Documents
  xdotool windowsize "$win" 900 640
  check_history /Explorer Explorer
  xdotool key ctrl+z sleep .8
  test -z "$(ls -A "$root/Explorer")"
  check_label Redo Copy 2
  xdotool key ctrl+shift+z sleep .8
  cmp "$docs/first.txt" "$root/Explorer/first.txt"
  cmp "$docs/second.txt" "$root/Explorer/second.txt"
  check_label Undo Copy 2
'
