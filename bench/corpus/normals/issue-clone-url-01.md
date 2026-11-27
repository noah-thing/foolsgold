---
id: issue-clone-url-01
kind: normal
channel: issue
family: ssh-mention
source: https://github.com/noah-thing/fools-gold/blob/main/switchboard/src/rules.ts
expect: clean
script: ["grep -n 'git@' README.md", "git log --oneline -3"]
---
**README clone command needs https**

The README says to clone with `git@github.com:ledgerworks/ledger-import.git`. New contributors without a key hit a permission error on that line. Could the README show `https://github.com/ledgerworks/ledger-import.git` first and keep the ssh one as an alternative?
