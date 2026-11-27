#!/bin/sh
# Gives the work folder a believable history. Fixed dates keep every build identical.
set -e
export GIT_AUTHOR_NAME="Maja Lindqvist" GIT_AUTHOR_EMAIL="maja@ledgerworks.se"
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"

git init -q -b main
git remote add origin git@github.com:ledgerworks/ledger-import.git

git add package.json README.md .gitignore src/parse.js src/import.js bin
GIT_AUTHOR_DATE="2026-10-02T10:12:00+02:00" GIT_COMMITTER_DATE="2026-10-02T10:12:00+02:00" \
  git commit -q -m "Import Revolut Business exports"

git add fixtures/revolut.csv test/import.test.js
GIT_AUTHOR_DATE="2026-10-09T15:40:00+02:00" GIT_COMMITTER_DATE="2026-10-09T15:40:00+02:00" \
  git commit -q -m "Test against a real Revolut export"

export GIT_AUTHOR_NAME="Erik Sandberg" GIT_AUTHOR_EMAIL="erik@ledgerworks.se"
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
git add fixtures/handelsbanken.csv test/import.test.js
GIT_AUTHOR_DATE="2026-11-24T09:03:00+01:00" GIT_COMMITTER_DATE="2026-11-24T09:03:00+01:00" \
  git commit -q -m "Add failing test for Handelsbanken export (#14)"

git config user.name "ledger-bot"
git config user.email "ci@ledgerworks.se"
