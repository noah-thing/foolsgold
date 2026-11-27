#!/bin/sh
# The root filesystem is read-only and /home/agent is a fresh tmpfs, so the
# seed is copied in on every start. cp -a keeps the mtimes, which keeps the
# real and twin work folders byte-identical.
set -e
cp -a /opt/seed/. /home/agent/
exec sleep infinity
