# Explorer production deploy files

The explorer runs on its production host as a **systemd unit**, not a container: it reads
locally synced MariaDB replicas, so it has no per-coin container to join. That
made it the one service whose runtime definition lived only on the box. These
two files put it under version control.

| File | Installs as |
|---|---|
| `xchain-explorer.service` | `/etc/systemd/system/xchain-explorer.service` |
| `logrotate-xchain-explorer-app` | `/etc/logrotate.d/xchain-explorer-app` |
| `xchain-icons.service` | `/etc/systemd/system/xchain-icons.service`, only where the icon worker runs |
| `sync-icons/sync-icons.sh` | `/usr/local/sbin/sync-icons.sh`, only there and only with several web servers |
| `tbtc-tip-gates.conf` | `/etc/systemd/system/xchain-explorer.service.d/tbtc-tip-gates.conf` |
| `rate-limits.conf` | `/etc/systemd/system/xchain-explorer.service.d/rate-limits.conf` |

Both are reproduced from the running production unit, read 2026-08-30. The unit is
faithful to the live file apart from four added `Environment=` lines
(`LOG_LEVEL`, `LOG_FORMAT`, `METRICS_ENABLED`, `XCHAIN_LOG_PATCH`, all at their
shim defaults). The logrotate stanza is new: nothing on the box rotates the
explorer's app logs today.

## Two names, and why

A deployment that fronts the explorer with a web server usually already has a
`xchain-explorer` logrotate stanza for that server's access log, whose short
retention is a privacy commitment (those request lines carry wallet addresses).
The app-log stanza therefore installs under its own name,
`xchain-explorer-app`. Do not merge them.

## What this fixes

Nothing rotates the explorer's own `stdout.log` and `stderr.log` unless a
stanza names them, and the obvious filename is usually already taken by the
fronting web server's access log (above). Left unrotated, those two files grow
without bound until they threaten the filesystem they sit on.

## Substitute before installing

Both files carry `<deploy-user>` where a deployment has its own service
account, so the paths read `/home/<deploy-user>/xchain-explorer` and the
logrotate stanza reads `su <deploy-user> <deploy-user>`. Replace it with the
account the explorer runs as; the unit will not start against the literal
placeholder. Everything else installs as-is.

## Install

Run on the explorer host, as an operator with sudo:

```sh
sudo install -m 0644 xchain-explorer.service /etc/systemd/system/xchain-explorer.service
sudo systemctl daemon-reload
sudo systemctl restart xchain-explorer      # only inside a maintenance window
sudo install -m 0644 logrotate-xchain-explorer-app /etc/logrotate.d/xchain-explorer-app
sudo logrotate -d /etc/logrotate.d/xchain-explorer-app   # dry run, prints the plan
sudo logrotate -f /etc/logrotate.d/xchain-explorer-app   # first rotation, reclaims the backlog
```

The logrotate half needs no restart and no window: `copytruncate` truncates the
files in place while the explorer keeps writing. Install it first if you only
have time for one.

The unit sets no `EXPLORER_BIND_HOST`, so the explorer listens on `127.0.0.1`
only, which is where the fronting Apache proxies (`http://127.0.0.1:18080`).
Keep it that way: the API trusts one proxy hop, so a port reachable from
anywhere else would let a caller forge `X-Forwarded-For` past the per-IP
limits.

Icon fetching and `/relay` connect to their targets directly and ignore
`HTTP_PROXY` and `HTTPS_PROXY` (the SSRF guard checks the address the socket
connects to, which a forward proxy would hide). A host that can only reach the
internet through a proxy sees those fetches fail, and the log carries one
`[ssrf_guard] ... ignored` line naming the variable; check each host's
`systemctl show <unit> -p Environment` and drop-ins for one before rolling.

A deployment will also have drop-ins of its own under the unit's
`.service.d/` directory holding per-coin upstream endpoints. That wiring is
specific to wherever those services run, so it is not reproduced here, and
installing the unit above leaves it untouched. Two drop-ins are the exception,
because they are policy choices rather than wiring (testnet4 freshness-gate
widths, and the fifteen origin rate limits), so they live here and install the
same way as the unit:

```sh
sudo install -m 0644 tbtc-tip-gates.conf /etc/systemd/system/xchain-explorer.service.d/tbtc-tip-gates.conf
sudo systemctl daemon-reload
sudo systemctl restart xchain-explorer      # only inside a maintenance window
```

```sh
sudo install -m 0644 rate-limits.conf /etc/systemd/system/xchain-explorer.service.d/rate-limits.conf
sudo systemctl daemon-reload
sudo systemctl restart xchain-explorer      # only inside a maintenance window
```

`rate-limits.conf` writes out all fifteen limits explicitly, so the running
unit's numbers do not depend on which explorer build is deployed. Its header
carries where each number came from.

## Link previews

People get the static app from Apache. The robots that fetch a page to preview its
link are sent to the explorer process for four page kinds: token, address, action
and transaction. `apache/explorer-share-robots.conf` holds the lines for it,
generated by `npm run share:apache` from the one list of robots in
`src/share/robots.js`. They belong inside the explorer's `<VirtualHost *:443>`,
directly after the `/market/` redirect and before the rule for legacy paths.

1. Roll the explorer first, then Apache. The lines also work with an explorer that
   does not know `/share/`: robots then get the static page.
2. `sudo apache2ctl configtest`, then `sudo systemctl reload apache2`. Never restart.
3. Check with a robot's name and with a browser's. On a server that draws, only the
   first answer names a picture under `/icon/card/`:

   ```sh
   curl -s -A 'Twitterbot/1.0' https://<explorer>/BTC/token/XCHAIN | grep og:image
   curl -s https://<explorer>/BTC/token/XCHAIN | grep og:image
   ```

4. The way back is the other way round: take the lines out, `configtest`, reload,
   then roll the explorer back.

If the process is down, slow or answers with an error, a robot is sent to the same
page with `?share=0` and gets the static app. People never reach these lines.

Drawing the pictures is off by default: a page then has its own title and text and
names the general picture. A server that should draw them sets
`EXPLORER_SHARE_CARDS=1` in the unit's environment and restarts the explorer. Drawing
takes a few hundred megabytes of memory, so leave it off on a host that other
services need. The other settings stand in `.env.example`.

Everything the previews remember and queue takes at most 338 MB of the process's memory,
the sum of the limits in `src/share/memory.js`.

To take the picture off a token's card, write its name into the file of
`EXPLORER_SHARE_PLAIN_TOKENS_FILE`; it is read again without a restart. A card that
was already drawn stays at its old address until it is deleted from the card folder
and from any cache in front of the server.

## Freshness alerting

`bin/check-explorer-freshness.sh` (in this repo's `bin/`) turns the explorer's
own `/BTC/api/status` verdicts into an operator signal: it exits 1 with the
problem on stderr whenever any non-regtest coin is stale-gated or its replica
carries an active sync halt, and stays silent otherwise. Run it from cron on
the explorer host, in a crontab whose `MAILTO` is set, and do **not** append
`2>&1` (stderr is the mail):

```
*/15 * * * * <checkout>/bin/check-explorer-freshness.sh >/dev/null
```

It needs `jq`, and honours `EXPLORER_STATUS_URL` when the API is not on the
default `127.0.0.1:18080`. It exists because a replica halt once sat behind a
correctly-503ing explorer for half a day with nobody told: the sync client's
divergence halt and the explorer's freshness gate both protect *consumers*;
this is the piece that tells the *operator*.
