#!/usr/bin/env bash
# Broadcast a note to every teammate's agent.
#   bash scripts/notice.sh "Deploy is live at https://..., pull now"
#   bash scripts/notice.sh --dry-run "..."   prints the result instead of pushing
#
# The note lands at the top of board/NOTICES.md on main. It's committed from a
# throwaway worktree, so your own branch and working tree are never touched.
set -euo pipefail

dry=0
if [ "${1:-}" = "--dry-run" ]; then dry=1; shift; fi
msg="$*"
if [ -z "$msg" ]; then
  echo 'usage: bash scripts/notice.sh "message"' >&2
  exit 1
fi

root=$(git rev-parse --show-toplevel)
who=$(git -C "$root" config fg.owner || true)
[ -n "$who" ] || who=$(git -C "$root" config user.name || echo team)
stamp=$(date '+%Y-%m-%d %H:%M')
line="- [$stamp] $who: $(printf '%s' "$msg" | tr '\n' ' ')"

wt=$(mktemp -d)/notice
cleanup() { git -C "$root" worktree remove --force "$wt" >/dev/null 2>&1 || true; }
trap cleanup EXIT

git -C "$root" fetch -q origin main
git -C "$root" worktree add -q --detach "$wt" origin/main

write_notice() {
  local f="$wt/board/NOTICES.md"
  if [ ! -f "$f" ]; then
    printf '# Notices\n\nNotes for every agent on the team, newest first. Send one with `bash scripts/notice.sh "message"`.\n\n' > "$f"
  fi
  # Insert the new line above the first existing notice, or at the end.
  awk -v line="$line" '
    !done && /^- \[/ { print line; done=1 }
    { print }
    END { if (!done) print line }
  ' "$f" > "$f.tmp" && mv "$f.tmp" "$f"
}

if [ "$dry" = 1 ]; then
  write_notice
  cat "$wt/board/NOTICES.md"
  exit 0
fi

for attempt in 1 2 3 4; do
  git -C "$wt" checkout -q --detach origin/main
  write_notice
  git -C "$wt" add board/NOTICES.md
  FG_ALLOW=1 git -C "$wt" commit -q -m "notice: $(printf '%s' "$msg" | head -c 60)"
  if git -C "$wt" push -q origin HEAD:main 2>/dev/null; then
    echo "sent: $line"
    exit 0
  fi
  git -C "$root" fetch -q origin main
done

echo "notice.sh: couldn't push after 4 tries; someone is pushing to main a lot. Try again." >&2
exit 1
