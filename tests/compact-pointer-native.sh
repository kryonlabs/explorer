#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=C.UTF-8
exec ../../ziran/ziran/tools/private-app timeout 48 sh -ec '
  . tests/desktop-waits.inc
  for app in thunar explorer; do
    root=$HOME
    if [ "$app" = explorer ]; then root=$ZX_NAMESPACE_ROOT; fi
    mkdir -p "$root/Files" "$root/Templates/BusinessCorrespondence"
    sample="$root/Templates/BusinessCorrespondence/Quotation.txt"
    echo sample > "$sample"
    if [ "$app" = thunar ]; then
      thunar "$root/Files" &
      title="Files - Thunar"
    else
      "${EXPLORER_TEST_BINARY:-build/explorer}" /Files & pid=$!
      title="File Manager"
    fi
    win=$(timeout 12 xdotool search --sync --onlyvisible --name "$title" | head -1)
    xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1.2 key ctrl+m sleep .5 mousemove --window "$win" 23 21 click 1 sleep .5
    hover() { xdotool mousemove --window "$win" "$1" "$2" sleep .55; }
    # Follow the same row through File, Create Document, the folder and leaf.
    hover 45 56; hover 200 56; hover 200 138; hover 470 138
    hover 720 138
    xdotool click 1 sleep .6
    if [ "$app" = thunar ]; then
      dialog=$(timeout 5 xdotool search --sync --onlyvisible --name "Create" | head -1)
      xdotool windowfocus "$dialog"
    fi
    xdotool key ctrl+a type Proposal.txt
    xdotool key Return
    wait_copy "$sample" "$root/Files/Proposal.txt"
    if [ "$app" = thunar ]; then thunar -q; else xdotool key ctrl+q; wait "$pid"; fi
  done
'
