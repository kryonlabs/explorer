#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 30 sh -ec '
  . tests/desktop-waits.inc
  mkdir -p "$ZX_NAMESPACE_ROOT/Reports/Invoices"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Reports/Invoices & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  wait_folder Invoices
  xdotool windowfocus "$win" windowsize "$win" 960 640 sleep .6
  # A short path should be readable alongside the totals and free space.
  check_status Invoices
  xdotool key alt+Up
  wait_folder Reports
  check_status "Reports$"
  xdotool key ctrl+q
  wait "$pid"
  trap - EXIT
'
