# On a private display, wait for a word to be painted before sending input.
# Return its top left corner in the double-size image used for recognition.
wait_word() {
  match=-iwF
  if [ "${4:-}" = exact ]; then match=-wF; fi
  case ${2:-head} in
    head) row=1 ;;
    tail) row='$' ;;
    *) row=$2 ;;
  esac
  for attempt in 1 2 3 4 5 6; do
    words=$(import -window "$win" png:- | convert - +repage ${5:+-crop "$5"} -resize 200% png:- |
      tesseract stdin stdout --psm "${3:-6}" tsv 2>/dev/null | grep '^5' | cut -f7,8,12)
    point=$(printf '%s\n' "$words" | grep "$match" -- "$1" | sed -n "${row}p" | cut -f1,2)
    if [ -n "$point" ]; then
      printf '%s\n' "$point"
      return 0
    fi
    sleep .25
  done
  printf 'Could not locate %s. Visible words on the last frame were\n%s\n' "$1" "$words" >&2
  return 1
}

wait_folder() {
  for attempt in $(seq 1 40); do
    title=$(xdotool getwindowname "$win")
    if [ "$title" = "$1 — File Manager" ]; then return 0; fi
    sleep .1
  done
  printf 'Expected folder %s, saw %s\n' "$1" "$title" >&2
  return 1
}

wait_created() {
  for attempt in $(seq 1 40); do
    if [ -d "$1" ]; then return 0; fi
    sleep .1
  done
  printf 'Folder was not created at %s\n' "$1" >&2
  return 1
}

wait_copy() {
  for attempt in $(seq 1 40); do
    if cmp -s "$1" "$2"; then return 0; fi
    sleep .1
  done
  cmp "$1" "$2"
}

# Limit recognition to Undo and Redo, away from the path and the file list.
history_labels() {
  import -window "$win" png:- | convert - +repage -crop 275x79+35+27 +repage -resize 300% png:- |
    tesseract stdin stdout --psm 6 2>/dev/null
}

wait_absent() {
  for attempt in $(seq 1 40); do
    if [ ! -e "$1" ] && [ ! -L "$1" ]; then return 0; fi
    sleep .1
  done
  printf 'Path still exists at %s\n' "$1" >&2
  return 1
}

# Match the bottom status line alone, without counting names in the file view.
check_status() {
  for attempt in 1 2 3 4 5 6; do
    text=$(import -window "$win" png:- |
      convert - +repage -gravity South -crop x26+0+0 +repage -resize 275% png:- |
      tesseract stdin stdout --psm 7 2>/dev/null)
    if printf '%s\n' "$text" | grep -Ei "$1"; then return 0; fi
    sleep .2
  done
  printf 'Expected %s in the status bar, saw %s\n' "$1" "$text" >&2
  return 1
}

# Image dimensions is the last checkable status item.
toggle_dimensions() {
  height=$(xdotool getwindowgeometry --shell "$win" | sed -n 's/^HEIGHT=//p')
  xdotool mousemove --window "$win" 60 $((height-13)) click 3 sleep .4 key End Return sleep .5
}
