#!/usr/bin/env bash
# Prints team notices this clone hasn't shown yet, then remembers them.
# Claude Code runs it on every prompt (see .claude/settings.json). Other tools:
# run it before each task. It never fails and never blocks for long.

root=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
state="$(git -C "$root" rev-parse --absolute-git-dir 2>/dev/null)/fg-notices"
mkdir -p "$state" 2>/dev/null || exit 0

# Fetch at most every 30 seconds, and give up after 4 seconds.
now=$(date +%s)
last=$(cat "$state/fetched" 2>/dev/null || echo 0)
if [ $((now - last)) -ge 30 ]; then
  if perl -e 'alarm 4; exec @ARGV' git -C "$root" fetch -q origin main 2>/dev/null; then
    echo "$now" > "$state/fetched"
  fi
fi

git -C "$root" show origin/main:board/NOTICES.md 2>/dev/null | grep -E '^- \[' > "$state/all" || exit 0
if [ ! -f "$state/seen" ]; then
  # First run in this clone: show only the three latest, not the whole history.
  tail -n +4 "$state/all" > "$state/seen"
fi
grep -vxF -f "$state/seen" "$state/all" > "$state/new" || true

if [ -s "$state/new" ]; then
  echo "TEAM NOTICE (new, from board/NOTICES.md on main). Read it, tell your human in one line, and follow it if it applies to your role:"
  cat "$state/new"
  cat "$state/new" >> "$state/seen"
fi
exit 0
