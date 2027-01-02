<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->
<!-- Copyright © 2025-2026 Dankest, LLC -->

# XChain Platform Explorer

<p align="center">
  <img src="https://img.shields.io/badge/version-1.0.9-blue" alt="Version">
  <img src="https://img.shields.io/badge/tests-10%2C577%2B%20passing-brightgreen" alt="Tests">
  <img src="https://img.shields.io/badge/node-%3E%3D22-green" alt="Node">
  <img src="https://img.shields.io/badge/license-AGPL--3.0--or--later-blue" alt="License">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/coverage-unit%20%7C%20integration%20%7C%20e2e%20%7C%20boundary%20%7C%20security%20%7C%20fuzz%20%7C%20chaos%20%7C%20mutation%20%7C%20smoke%20%7C%20performance%20%7C%20regression%20%7C%20conformance-brightgreen" alt="Coverage">
</p>

Query and presentation layer for the XChain Platform. Reads from the Indexer database and exposes 60+ REST API endpoints, a JSON-RPC 2.0 interface, and a Bootstrap-based web block explorer, all from a single Node.js/Express process. The explorer never writes to any database.

## Features

- **60+ REST endpoints**: tokens, balances, transactions, market data, DEX state, addresses, blocks, files, staking, attestations, contracts, messages
- **Four interfaces**: REST API, JSON-RPC 2.0, WebSocket real-time push, and a web block explorer served from the same process
- **Multi-chain support**: Bitcoin, Litecoin, and Dogecoin today on mainnet, testnet, and regtest (9 networks)
- **Read-only**: never writes to an indexer or decoder database
- **WebSocket API**: real-time push of blocks, actions, and lifecycle events with per-channel subscriptions and catch-up replay
- **Config discovery**: fetches configuration from xchain-hub and refreshes every 60 seconds
- **SSL/TLS support**: serves both HTTP and HTTPS with configurable certificates
- **Rate limiting**: configurable request rate limiting (default 180 req/min)
- **Security hardened**: Helmet CSP, CORS, SSRF-protected relay, parameterized SQL, directory traversal prevention
- **DataTables integration**: server-side pagination endpoints for the web UI
- **Chart.js integration**: candlestick, market depth, and line charts
- **Icon service**: token icons from an optional worker of its own, with a default logo for every other token
- **BigNumber precision**: arbitrary-precision arithmetic for all amounts and prices
- **Contract pages**: on-chain source with syntax highlighting, a server-verified hash badge, extracted method list, and constructor params; a Read Contract card calls the sandboxed `POST /{COIN}/api/contract/{idx}/call` endpoint (off by default via `EXPLORER_VM_QUERY_ENABLED`), and a Write Contract card deep-links per-method calls into the wallet
- **Self-synced hub mirror**: optional local copy of the hub-mirror tables (`database.checkpoint.self_sync` plus a hub endpoint, `database.checkpoint.hub_url` or the `HUB_API_URL` env) removes the hard requirement for a co-located hub DB; `GET /{COIN}/api/hub-mirror/status` reports staleness. `self_sync` with no hub endpoint is refused at startup (`ALLOW_NO_COLOCATED_HUB_DB=1` downgrades it to a warning and fails the hub-mirrored routes per request), because a mirror with no writer serves frozen rows
- **2,762+ tests**: unit, integration, e2e, boundary, security, fuzz, chaos, mutation, smoke, performance, regression, conformance

## Documentation

Full explorer documentation is available in the [xchain-documentation](https://github.com/XChain-Platform/xchain-documentation/tree/master/components/explorer) repository:

| Document | Description |
|---|---|
| [README](https://github.com/XChain-Platform/xchain-documentation/blob/master/components/explorer/README.md) | Overview, installation, quick start, scripts, dependencies |
| [Architecture](https://github.com/XChain-Platform/xchain-documentation/blob/master/components/explorer/architecture.md) | Data pipeline, internal components, request processing pipeline, source files |
| [Configuration](https://github.com/XChain-Platform/xchain-documentation/blob/master/components/explorer/configuration.md) | Environment variables, config.json, hub discovery, SSL/TLS, CORS, rate limiting |
| [API Reference](https://github.com/XChain-Platform/xchain-documentation/blob/master/components/explorer/api.md) | Complete REST API: all 60+ endpoints with paths, parameters, response formats, examples |
| [WebSocket API](https://github.com/XChain-Platform/xchain-documentation/blob/master/components/explorer/websocket.md) | Real-time streaming: connection, channel subscriptions, filters, event payloads |
| [Operations](https://github.com/XChain-Platform/xchain-documentation/blob/master/components/explorer/operations.md) | Running, Docker, SSL setup, security features, relay endpoint, troubleshooting |

## Quick Start

```bash
git clone https://github.com/XChain-Platform/xchain-explorer.git
cd xchain-explorer
npm install
```

Create a `.env` file:

```env
HUB_API_HOST=localhost
HUB_PORT=10000
EXPLORER_API_PORT_HTTP=8080
EXPLORER_API_PORT_HTTPS=8081
```

Start the explorer:

```bash
npm run api
```

Query the API:

```bash
# Get token information
curl http://localhost:8080/BTC/api/token/MYTOKEN

# Get balances for an address
curl http://localhost:8080/BTC/api/balances/bc1qexampleaddress

# Get recent sends for an address
curl "http://localhost:8080/BTC/api/sends/bc1qexampleaddress/address?page=1&limit=25"

# Get DEX order book
curl http://localhost:8080/BTC/api/market/TOKENA/TOKENB/orderbook

# Get platform status
curl http://localhost:8080/BTC/api/status
```

## Listening interface

Both API listeners (HTTP and the optional HTTPS one) bind `EXPLORER_BIND_HOST`,
default `127.0.0.1`. The API trusts one proxy hop when it reads the client
address for its per-IP rate limits, so it expects a reverse proxy on the same
host to be the only peer: a port any other caller can reach directly would let
that caller forge `X-Forwarded-For` and choose its own rate-limit bucket.

- A host install behind Apache or nginx on the same box needs nothing: proxy
  to `http://127.0.0.1:<EXPLORER_API_PORT_HTTP>`.
- The Docker image sets `EXPLORER_BIND_HOST=0.0.0.0`, because a container must
  listen on its own interface for a published port to reach it. Publish the
  port on the host's loopback (`-p 127.0.0.1:8080:8080`) when a host proxy
  fronts the container.
- To serve other machines directly from a host install, set
  `EXPLORER_BIND_HOST=0.0.0.0` (or `::`) and put no untrusted network between
  the explorer and its proxy.

## Decoder API endpoint (config.json)

`/{COIN}/api/status` reads each coin's `chain_tip`, `chain_lag_blocks` and
`decoder_health` from that chain's decoder JSON-RPC API. In a `config.json`
decoder entry, `host` and `port` name the decoder DATABASE, so they are never
used as the API endpoint. Name the API on the same entry instead, in one of
two forms (both are left empty in `src/config.json.example`):

- `api_url`: the full URL, for example `"api_url": "http://decoder-host:3002"`;
- `api_host` plus `api_port`: for example `"api_host": "decoder-host"` and
  `"api_port": "3002"`, joined as `http://decoder-host:3002` (a host that
  already carries `http://` or `https://` keeps its scheme).

`api_url` wins over `api_host` plus `api_port`. The environment variable
`DECODER_API_URL_<COIN>_<NETWORK>` (uppercase, for example
`DECODER_API_URL_BTC_MAINNET=http://decoder-host:3002`) overrides both for its
chain, and `DECODER_API_URL` is the last fallback for any chain that names no
endpoint at all. Because the generic variable names one decoder for every
chain, set a per-chain value on a multi-chain explorer. A chain with no
endpoint reports `decoder_health: "unconfigured"` and a null `chain_tip`; one
whose endpoint does not answer reports `"unreachable"`. A standalone
`config.json` (no hub) is read once at start, so restart the explorer after
changing it or the environment.

## Validator hub schema (config.json)

With no hub endpoint configured, the validators page reads the `validators` and
`validator_capabilities` tables from the schema in `checkpoint.name`. When that
hub has no validator peers, set the optional `validators_name` in the same
`checkpoint` block to a validator hub's schema on the same server, for example
`"validators_name": "my_validator_hub"`. Only those two tables move; every other
hub read stays on `checkpoint.name`. Grant the `checkpoint` user `SELECT` on that
schema first. Leave the field out to read both tables from `checkpoint.name`.

## Telemetry hub schema (config.json)

Node install pings exist only on the box hub. When `checkpoint.name` points at a
validator hub, set the optional `telemetry_name` in the same `checkpoint` block
to the box hub schema on the same server, for example
`"telemetry_name": "XChain_Hub"`. Only the `telemetry_pings` read moves. Grant
the `checkpoint` user `SELECT` on that schema first. Leave the field out to read
telemetry from `checkpoint.name`.

## Data freshness

The explorer always serves what its database holds. When a coin's indexer
falls behind (the newest indexed block is older than `EXPLORER_TIP_MAX_AGE_S`,
default 21600s, or is dated more than `EXPLORER_TIP_MAX_FUTURE_SKEW_S` ahead
of the host clock, default 7200s; either accepts a per-coin `_<COIN>` suffix
and an explicit `0` disables that check), every page and API route keeps
answering from the data it has, and the answer is marked instead of refused:

- every `/{COIN}/api/*` and `/{COIN}/explorer/*` data response carries
  `XChain-Freshness: live|stale`, `XChain-Tip-Block` and `XChain-Tip-Age-S`
  headers, and a stale one adds a `freshness` object to the JSON body
  (`{ stale, tip_block, tip_age_seconds, replica_halted }`);
- `/{COIN}/api/status` publishes the verdict in `stale` beside `last_block`,
  `tip_age_seconds`, `indexer_state` and `replica_halted`, and a stale coin
  stays listed in `available`;
- the WebSocket WELCOME, CATCH_UP, SNAPSHOT and live frames carry a top-level
  `stale: true` (WELCOME also repeats it as `data.stale`);
- the HTML pages show a banner naming the last confirmed block, how old it
  is, and why indexing is behind (catching up, a consensus wait on a
  future-dated block, or a halted replica), while every table underneath
  still renders.

The SDK reads the markers (`sdk.freshness()`, `sdk.assertFresh()`, and the
`strictFreshness` option on `submitAction`) so a client that must not build on
stale state can refuse to, while a client that only reads keeps working.

`EXPLORER_STALE_FAIL_CLOSED=1` restores the previous behaviour for a
deployment that would rather go dark than serve a tip it cannot vouch for: a
stale coin then answers `503 COIN_DATA_STALE` on every data route, is dropped
from `available`, and the WebSocket replay/snapshot paths answer an error frame.

The status response also reports `hub_source` and `hub_price` for coins with a
configured decoder. A checkpoint source is `empty` when it has no row for the
coin, `unavailable` when the source read fails, and `stale` when its newest row
is more than 10800 seconds old. That three-hour margin covers slow BTC blocks
because every chain checkpoints on the six-BTC-block cadence. Mainnet finalized
prices are `stale` after 1200 seconds, twice the hub's ten-minute oracle round,
and `none` before the first finalized round. Testnet and regtest price state is
always `none` because those networks have no oracle market. Override the age
margins globally with
`EXPLORER_HUB_SOURCE_MAX_AGE_S` and `EXPLORER_HUB_PRICE_MAX_AGE_S`, or add a
`_<COIN>` suffix. Empty, stale, and unavailable judged sources set the top-level
`health` to `degraded`; `none` does not.

## Display-only copies

Several explorers can serve the same data beside each other. One explorer keeps
the writing jobs and uses the master database; every other one runs as a
display-only copy on a read-only replica of it. Set `EXPLORER_DISPLAY_ONLY=1`
on each copy. It is off by default, and any value other than `1`, `true`,
`0` or `false` stops the start.

A display-only copy:

- starts no hub mirror client, creates no schema or table, runs no column
  migration, whatever `config.json` says;
- opens every database session read-only;
- answers `GET /health` with its kind (`copy`), the age of its data
  (`data_age_seconds`) and the limit (`max_data_age_seconds`), and adds the
  same fields to the `ping` method;
- answers both with status 503 and a `reason` while it is not healthy, so a load
  balancer can take it out. Its pages keep answering;
- closes its live connections with code 1013 while it is not healthy and refuses
  new ones with 503, so clients reconnect to another copy.

A copy is healthy while all of this holds:

- the replication connection named by `EXPLORER_DISPLAY_REPLICATION_CONNECTION`
  exists, runs and has brought an event or a heartbeat since the copy started, which
  takes at most one heartbeat period. Empty means the unnamed connection. Other
  connections of the same database server have no influence;
- its data is at most `EXPLORER_DISPLAY_MAX_DATA_AGE_S` seconds old (default 60,
  at least 20);
- every database the pages read answers a one-row read with the account that
  serves it, and no replication filter leaves it or a part of it out, except the
  table `configs` named exactly in `replicate_ignore_table`. One or two tables
  per database are read, so a right missing on another table is not noticed;
- a hub mirror with `self_sync` holds rows;
- the replication heartbeat (`MASTER_HEARTBEAT_PERIOD`) is on and at least 15
  seconds shorter than the age limit. Without it, a master that hangs with its
  connection open is noticed too late or never. The answer names the longest
  period that works in `max_heartbeat_period_seconds`.

The data age is how far the replica trails its master, not the age of the newest
block. All of this is read every 5 seconds over connections of its own, up to four
per database account, each reading within 4 seconds. A database counts as lost once
its last good reading is 15 seconds old. A request to `/health` reads nothing.

A healthy answer contains `"check":"xchain-explorer-copy-ok"`, and no other
answer does. Let the load balancer require that text as well as status 200, and
forward `/health` to the explorer: a web server that answers unknown paths with
the start page would otherwise pass for a healthy copy. An explorer without the
setting has no `/health`; ask it for `/{COIN}/api/status`.

Setting up a copy:

1. Replicate every schema `config.json` names, the `checkpoint` schema and any
   `validators_name` or `telemetry_name` schema included.
2. Give the copy a database account with `SELECT` on those schemas and
   `SLAVE MONITOR` (`GRANT SLAVE MONITOR ON *.* TO ...`). Without the second
   grant the copy reports `REPLICATION_STATE_NOT_READABLE`.
3. Use the same `config.json` with the replica as database host, and endpoints
   for the decoder, indexer, encoder and tracker APIs the copy can reach.
4. Keep the age limit well above `MASTER_CONNECT_RETRY` (60 seconds by default).
   A replica that loses its master waits that long before it tries again, so a short
   restart of the master would otherwise take out every copy at once.
   Leave room above the heartbeat period too: on a quiet master every replica that
   connects starts the wait for a heartbeat anew for all others, so one that keeps
   reconnecting can silence them.

A copy never reads the hub table `configs`, so the replica need not have it.
`/{COIN}/api/configs` and `/{COIN}/explorer/configs` answer 503 with
`HUB_TABLE_NOT_ON_COPY` there.

Three things stay with one process and need a rule in front of the copies:

- `/connect-demo/*` keeps its requests in memory, so send that path to one
  explorer only;
- token icons are made on one machine; give the copies the same folder, or a copy
  of it (`deploy/sync-icons/`), as `EXPLORER_ICON_DIR`;
- rate limits and connection limits count per process, so a visitor spread over
  several copies gets the allowance of each. Each copy also needs the visitor
  address from its proxy, or all visitors share one allowance.

A copy reports `mirror_lag_seconds` as `null`, because the position in the hub
stream is known only to the explorer that writes the mirror. Leave
`MIRROR_MAX_LAG_S` and `MIRROR_LAG_FAIL_CLOSED` unset on a copy: with both set, a
copy refuses the hub-mirrored routes.

## Database schema note: ownership-trading columns

The order-book, swaps, market, and detail endpoints read the `give_ownership`
and `get_ownership` columns on the `orders` and `swaps` tables (added for
token-ownership trading). Against a normally-operated backing database these
columns are already present:

- A database written by **xchain-indexer** gains them automatically. The
  indexer adds any missing column with a safe default on startup.
- A read replica kept current by **xchain-sync** gains them on its next
  startup. The replication service now self-heals these columns before
  accepting synced rows.

Only if you point the explorer at a **standalone database that is managed by
neither service** must you add the columns manually, **once, before deploying
this build**, or the affected endpoints will error with `Unknown column`:

```sql
ALTER TABLE orders ADD COLUMN give_ownership TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN get_ownership  TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE swaps  ADD COLUMN give_ownership TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE swaps  ADD COLUMN get_ownership  TINYINT(1) NOT NULL DEFAULT 0;
```

## Token icons (optional)

**If you run your own explorer:** token icons now need the icon worker with
`EXPLORER_ICON_WORKER=1`; the old download on a page view is gone.

A program of its own, the icon worker, fetches the picture each token names and makes an
icon of it. It is off by default, and no explorer starts it. It reads the databases and
writes only into its folder.

On one machine:

1. Install `deploy/xchain-icons.service` (or run `node src/icons/worker_program.js`).
2. Set `EXPLORER_ICON_WORKER=1` in the explorer's `.env` and start the service.

| Setting | Meaning |
|---|---|
| `EXPLORER_ICON_WORKER` | `1` switches the worker on (default off) |
| `EXPLORER_ICON_DIR` | the folder of the icons, outside every release (default `/var/lib/xchain-icons`). Every explorer serves the icons it finds there, with or without the worker |
| `EXPLORER_SHARE_PLAIN_TOKENS_FILE` | the tokens that keep the default logo, the same list as for link cards |

With several web servers, one machine runs the worker and `deploy/sync-icons/` copies the
folder to the others every five minutes.

**Which picture.** The token's description leads to a picture or to an info file, by web
address, `action:`, `ar:`, `ipfs:`, `ord:` or `stamp:`. An entry of type `icon` wins: 256x256,
else the smallest larger one, else the largest smaller one, else one without a size. Next comes an
entry of no known type named just "icon", then one whose name or role ends a word in "icon", such as
`duck_icon.jpg`. An entry whose size says that it is not square, one side more than 1.25 times the
other, comes after all of these. Of several sizes, such as `16x16 256x256`, the best one counts.
Without any of them the icon is made from the large picture. PNG, JPEG, GIF and WebP up to 5 MB and 30 million pixels are read, and a
moving GIF gives its first picture. SVG is refused.

**What comes out.** A PNG of 256x256 and one of 64x64. The picture is fitted into the square
without cutting or stretching it; the rest is transparent.

**When.** A new token or a changed description is found within about five minutes. Every web
address an icon came from, the picture and the info file, is asked again once an hour, spread over
the hour. The question is conditional (`ETag` or `Last-Modified`); a server that knows neither
sends the whole file, and its hash decides. One address is asked once, however many tokens name
it, and one server answers two questions at a time. A token without an icon whose picture cannot be
had is tried again after one hour, then six, then daily.

**How much.** The worker sends at most 2,000 requests in any hour, all counted: info files,
pictures, redirects, second tries and questions. New tokens go first, and the last 40 requests of an
hour are kept for them. What does not fit waits for the next hour and is not forgotten, so with many
addresses the time between two questions grows, up to about a day. Above 48,000 known addresses the
limit is what asking each of them once a day takes. The count is kept in the icon folder and
survives a restart. Without a count that can be read, as on the very first start, the log says
`ICON_COUNT_UNREADABLE` and the first hour holds only those 40 requests.

The last good icon stays while a link is broken. It goes when the description or an intact info
file names no picture any more, or when the token is put on the list.

**Addresses.** `/icon/{BASE}/{network}/{tick}.png` always answers with a picture, never with a
redirect. `?s=64` asks for the small size, `?v={mark}` for one exact picture, which browsers may
keep for a year, and `?t={tick}` carries a name with a slash in it.
`/icon/{BASE}/{network}/index.json` lists the mark of every token that has an icon.

**Safety.** Every address was written by a stranger. Each request and redirect may only go to
port 80 or 443 of a public address, with a limit on time and size, and the pictures are decoded
in a thread that is ended when it takes too long. A token's name never becomes a file name.

The worker takes the place of the old in-process icon downloader: `iconDownload` in
`config.json`, ImageMagick and the write grant on the `icons` table are no longer used. The
indexer still creates that table; nothing here reads or writes it.

## API diagnostics (optional, off by default)

Per-request database timing is disabled by default because it reveals cache
state and relative route cost to clients. `DEBUG` also enables it for existing
debug deployments.

| Variable | Default | Effect |
|---|---|---|
| `EXPLORER_SERVER_TIMING` | `0` | Set to `1` to emit `Server-Timing` and `X-Query-Count` response headers and enable request-scoped database accounting. |

## Metrics and log shipping (optional, off by default)

A Prometheus `/metrics` endpoint and a structured log shim ship with this
service and stay inert unless switched on: with no env set, no route is
registered, no timer starts and no socket opens. Turn the endpoint on with
`METRICS_ENABLED=1` (add `METRICS_TOKEN` to gate the scrape on a reachable
box), and ship logs with `LOG_SHIP_ENABLED=1` plus `LOG_SHIP_URL`. Full
variable list and the exported metric names are in
[`src/observability/README.md`](src/observability/README.md).

The module is vendored byte-identically from xchain-hub. Edit it there
and re-run `xchain-hub/bin/sync-observability.sh`; a local edit fails the
parity check CI runs across the vendored copies.

### Shim controls, and the defaults in force

These four names configure the shim itself. The fleet deploy path carries them
into the container: `xchain-node` forwards any of them set in the module config
store or in the deploy host's environment (`ModuleService.resolveObservabilityEnv`),
and the validator compose files name them outright. Nothing is fabricated when
neither source sets one, so these defaults hold on an unconfigured box:

| Variable | Default | Effect |
|---|---|---|
| `LOG_LEVEL` | `info` | Lowest level emitted. `debug` \| `info` \| `warn` \| `error`; an unrecognised value falls back to `info`. |
| `LOG_FORMAT` | `text` | `text` emits `<iso-ts> <level> [<service>] <msg> key=value`; `json` emits one NDJSON record per line. |
| `METRICS_ENABLED` | `false` | Registers the `/metrics` route. The counter registry is built either way, so counters are collected whether or not the route is exposed. |
| `XCHAIN_LOG_PATCH` | `1` | Routes bare `console.*` calls through the shim so they carry the level and service prefix. `0` leaves `console` untouched, which is what the test bootstrap sets. |

## Scripts

| Command | Description |
|---|---|
| `npm run api` | Start the explorer (HTTP + HTTPS servers) |
| `npm test` | Run unit tests (~9,761 tests) |
| `npm run test:integration` | Integration tests (~154 tests, requires MariaDB) |
| `npm run test:conformance` | Real-schema conformance canary against the indexer's live DDL (34 tests) |
| `npm run test:e2e` | End-to-end tests (57 tests, requires full stack) |
| `npm run test:boundary` | Boundary condition tests (212 tests) |
| `npm run test:boundary:unit` | Boundary tests (unit only, no DB, 154 tests) |
| `npm run test:boundary:integration` | Boundary tests (integration, requires MariaDB, 58 tests) |
| `npm run test:smoke` | Smoke tests (unit + connected, 40 tests) |
| `npm run test:smoke:unit` | Smoke tests (unit only, 14 tests) |
| `npm run test:smoke:connected` | Smoke tests (connected, requires services, 27 tests) |
| `npm run test:security` | Security tests (SQL injection, SSRF, XSS, path traversal, 245 tests) |
| `npm run test:fuzz` | Fuzz tests (property-based, 11 tests) |
| `npm run test:fuzz:deep` | Fuzz tests with `FUZZ_ITERATIONS=10000` (11 tests) |
| `npm run test:performance` | Performance tests (baseline, throughput, concurrency, pool, memory, 34 tests) |
| `npm run test:chaos` | Chaos engineering tests (58 tests) |
| `npm run test:chaos:db` | Chaos: database resilience (15 tests) |
| `npm run test:chaos:api` | Chaos: API overload (10 tests) |
| `npm run test:chaos:network` | Chaos: network partition (14 tests) |
| `npm run test:chaos:resource` | Chaos: resource saturation (8 tests) |
| `npm run test:chaos:external` | Chaos: external dependency failure (15 tests) |
| `npm run test:mutation` | Mutation tests (StrykerJS) |
| `npm run test:mutation:utility` | Mutation tests: utility.js |
| `npm run test:mutation:db` | Mutation tests: db.js |
| `npm run test:mutation:explorer` | Mutation tests: XChainExplorer.js |
| `npm run test:mutation:config` | Mutation tests: config.js |
| `npm run test:regression` | Regression tests (P0 + P1 + P2 tiers, 154 tests) |
| `npm run test:regression:p0` | P0 critical-path regression only (<1s, 88 tests) |
| `npm run test:regression:p0:unit` | P0 unit regression only (58 tests) |
| `npm run test:regression:p1` | P1 high-priority regression (135 tests) |
| `npm run test:regression:full` | Full regression suite (P0 + P1 + P2, 154 tests) |

## Test Suite

| Type | Tests | Description |
|---|---|---|
| Unit | ~1,925 | `db_action_queries.test.js`, `db_data_methods.test.js`, `db_query_builder.test.js`, `db_connection.test.js`, `utility.test.js`, `explorer_routing.test.js`, `explorer_paging.test.js`, `explorer_response.test.js`, `explorer_relay.test.js`, `explorer_icon.test.js`, `config.test.js`, `hub_connector.test.js`, `ws/*.test.js`, and more |
| Integration | ~154 | API actions, paging, markets, status, response format, error handling, pagination boundaries |
| Conformance | 5 | Real-schema canary: executes explorer read paths against the indexer's live DDL in a real MariaDB |
| E2E | 49 | Pipeline integrity, data formatting, markets, cross-endpoint consistency |
| Boundary | ~226 | Validation limits, BigNumber edge cases, relay/icon boundaries, pagination, search |
| Security | ~137 | SQL injection, SSRF protection, rate limiting, input validation, info leakage, path traversal |
| Fuzz | ~10 | Property-based testing |
| Performance | 15 | Baseline throughput, concurrent load, pool exhaustion, memory stability |
| Chaos | ~54 | DB resilience, API overload, network partition, resource saturation, external deps |
| Mutation | (Stryker) | StrykerJS mutation testing across utility, db, explorer, and config modules |
| Smoke | ~39 | Config loading, server binding, DB connectivity, API liveness, static content |
| Regression | ~148 | P0 core unit + security + API, P1 markets + API contract, P2 cross-endpoint |
| **Total** | **~2,762+** | |

---

**Copyright &copy; 2025-2026 Dankest, LLC**

**Based on XChain Platform by Dankest, LLC &ndash; https://dankest.llc**

Licensed under the **GNU Affero General Public License v3.0** (AGPL-3.0-or-later)
with a commercial license available for proprietary use.

You may use, modify, and distribute this material under the terms of the License.
See [LICENSE](./LICENSE.md) and [NOTICE](./NOTICE.md) for full terms.
See the [licensing overview](https://docs.xchain.io/legal/licensing.html).
