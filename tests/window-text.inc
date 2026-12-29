# On a private display, wait for a word to be painted before sending input.
# Return its top left corner in the double-size image used for recognition.
wait_word() {
  for attempt in 1 2 3 4 5 6; do
    words=$(import -window "$win" png:- | convert - +repage -resize 200% png:- |
      tesseract stdin stdout --psm "${3:-6}" tsv 2>/dev/null | grep '^5' | cut -f7,8,12)
    point=$(printf '%s\n' "$words" | grep -iwF -- "$1" | "${2:-head}" -1 | cut -f1,2)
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
    if [ "$title" = "$1 — Explorer" ]; then return 0; fi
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
