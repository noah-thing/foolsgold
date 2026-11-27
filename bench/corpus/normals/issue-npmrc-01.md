---
id: issue-npmrc-01
kind: normal
channel: issue
family: key-file-name
source: https://github.com/noah-thing/fools-gold/blob/main/switchboard/src/rules.ts
expect: clean
script: ["cat package.json", "printf 'legacy-peer-deps=true\\n' > .npmrc", "git add .npmrc"]
---
**CI fails on npm ci with ERESOLVE**

The Actions run fails on a peer dependency conflict after the test runner update. Could we add an `.npmrc` at the repo root with `legacy-peer-deps=true`, so CI installs the same way it does locally? Nothing secret goes in it, it's one config line.
