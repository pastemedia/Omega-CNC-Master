#!/bin/sh
set -eu
for d in "$1"/target[0-8]; do
  cc -std=c99 -Wall -Wextra -Werror "$d/verify.c" -o "$d/replay"
  "$d/replay" < "$d/vectors.txt"
  # Changing the expected output on the first scan must fail.
  if awk 'NR==1 {$9=255; print; exit}' "$d/vectors.txt" | "$d/replay" 2>/dev/null; then
    echo "Undetected replay mismatch for $d" >&2
    exit 1
  fi
  echo "Verified $d"
done
