#!/bin/bash
#*********************************************************************
#
# Copyright © 2025-2027 Dankest, LLC
# Based on XChain Platform by Dankest, LLC - https://dankest.llc
#
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# This file is part of XChain Platform. Licensed under the GNU Affero
# General Public License v3.0 or later; see LICENSE.md. A commercial
# license (without AGPL source-disclosure terms) is available -
# contact legal@dankest.llc.
#
#*********************************************************************
# sync-icons.sh - copy the folder of the icon worker to the web servers.
#
# Hosts, key and paths come from the environment. Run it every five minutes.
#
#   - Pictures go first, the indexes and the deletions second, so an index on a
#     web server never names a picture that is not there yet. rsync writes each
#     file under another name and renames it, so nobody is served half a file.
#   - A picture never changes under its name, so a quiet run sends nothing.
#   - It deletes on a web server only below ICONS_DEST, and only when the source
#     is a real icon folder. An empty source is an error and changes nothing.
set -u

# --- deployment configuration (override in the environment) ------------------
SRC="${ICONS_SRC:-/var/lib/xchain-icons/}"
DEST="${ICONS_DEST:?set ICONS_DEST to the icon folder on the web servers}"
TARGETS="${ICONS_TARGETS:?set ICONS_TARGETS to a space-separated list of web servers}"
SSH_KEY="${ICONS_SSH_KEY:?set ICONS_SSH_KEY to the private key authorised on the web servers}"
REMOTE_USER="${ICONS_REMOTE_USER:-www}"
LOCKFILE="${ICONS_LOCKFILE:-/var/tmp/sync-icons.lock}"
LOGFILE="${ICONS_LOGFILE:-/var/log/sync-icons.log}"

log(){ echo "[$(date -u '+%F %T UTC')] $*" >> "$LOGFILE"; }
# A failure goes to the log and to cron, which mails it.
fail(){ log "FATAL: $*"; echo "sync-icons: $*" >&2; exit 1; }

# The trailing slash means "what is in the folder" to rsync.
SRC="${SRC%/}/"
DEST="${DEST%/}/"
case "$DEST" in
    */../*|*/./*) fail "ICONS_DEST must not go up: $DEST" ;;
    /*/*/) ;;
    *) fail "ICONS_DEST must be a full path of its own, two folders deep or more: $DEST" ;;
esac

# One run at a time. An empty lock file means that nobody runs, and the number of a
# process that is gone counts for nothing.
OLDPID=$(cat "$LOCKFILE" 2>/dev/null)
if [ -n "$OLDPID" ] && kill -0 "$OLDPID" 2>/dev/null; then
    log "already running as pid $OLDPID; exiting"
    exit 0
fi
echo $$ > "$LOCKFILE" || fail "cannot write $LOCKFILE"
trap ': > "$LOCKFILE"' EXIT

[ -d "$SRC" ] || fail "source $SRC is missing"
ls "$SRC"*/*/index.json > /dev/null 2>&1 || fail "source $SRC holds no icons; nothing was copied or deleted"

send(){
    rsync -rlt --chmod=D755,F644 --timeout=60 --stats --exclude=/.state "${@:2}" \
          -e "ssh -i $SSH_KEY -o BatchMode=yes -o ConnectTimeout=15 -o StrictHostKeyChecking=accept-new" \
          "$SRC" "${REMOTE_USER}@$1:$DEST" 2>&1
}

RC_TOTAL=0
SUMMARY=""
for T in $TARGETS; do
    OUT=$(send "$T" --exclude=index.json && send "$T" --delete-after)
    RC=$?
    if [ $RC -ne 0 ]; then
        log "$T: FAILED rc=$RC: $(echo "$OUT" | grep -i -E 'error|denied|refused|failed' | head -3 | tr '\n' ' ')"
        echo "sync-icons: $T failed with rc=$RC, see $LOGFILE" >&2
        RC_TOTAL=$RC
        continue
    fi
    SENT=$(echo "$OUT" | awk -F: '/files transferred/ { gsub(/[^0-9]/, "", $2); n += $2 } END { print n + 0 }')
    SUMMARY="$SUMMARY $T=$SENT"
done
log "done, files sent:${SUMMARY:- none} (worst rc=$RC_TOTAL)"
exit $RC_TOTAL
