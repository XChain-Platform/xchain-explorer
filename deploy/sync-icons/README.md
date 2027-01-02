# sync-icons

Copies the folder of the icon worker (`../xchain-icons.service`) to the web servers.
One machine runs the worker; the web servers only serve. An operator with one machine
needs none of this.

| File | Deployed to | Typical path |
|---|---|---|
| `sync-icons.sh` | the machine of the icon worker | `/usr/local/sbin/sync-icons.sh`, mode 755, root-owned |

## Cron

```cron
*/5 * * * * root . /etc/default/xchain-icons; /usr/local/sbin/sync-icons.sh >/dev/null
```

Leave the error output alone: it is empty in a good run, and cron mails it in a bad one.

## Settings, in `/etc/default/xchain-icons`

Write each line with `export`.

| Variable | Meaning |
|---|---|
| `ICONS_SRC` | the folder of the icon worker (default `/var/lib/xchain-icons/`) |
| `ICONS_DEST` | the icon folder on the web servers, a folder of its own outside every release |
| `ICONS_TARGETS` | the web servers, with spaces between them |
| `ICONS_SSH_KEY` | private key authorised on the web servers |
| `ICONS_REMOTE_USER` | account on the web servers (default `www`) |
| `ICONS_LOCKFILE`, `ICONS_LOGFILE` | lock and log (defaults `/var/tmp/sync-icons.lock`, `/var/log/sync-icons.log`) |

## On each web server

1. Make the folder `ICONS_DEST`, owned by the account the script logs in as, mode 755.
2. Set `EXPLORER_ICON_DIR` to it for the explorer and restart the explorer once.

The script deletes only inside `ICONS_DEST`. When its source holds no icons it changes
nothing, writes to the log and ends with an error.
