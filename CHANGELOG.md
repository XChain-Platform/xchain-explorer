# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

- Every place that shows a token shows its icon, and the token page shows the icon beside the large image.
- A program of its own, off by default, fetches the pictures of tokens and keeps them as icons of 256x256 and 64x64 in a folder outside the release.
- Once an hour that program asks for every picture and info file it knows whether it changed, and fetches only what did.
- That program sends at most 2,000 requests an hour, redirects and second tries included, and new tokens go first.
- An icon named in a token's info file wins, by size and square ones first, and without one the icon is made from the large picture.
- `/icon/{BASE}/{network}/{tick}.png` answers with the default logo itself instead of a redirect to it.
- A new icon has a new address, so no browser keeps an old one.
- `deploy/sync-icons` copies the icon folder to other web servers every five minutes.
- An explorer that showed token icons through `iconDownload` now needs the icon worker with `EXPLORER_ICON_WORKER=1`.
- The old icon download inside the explorer is gone, with its `iconDownload` settings, ImageMagick and its writes into the indexer's `icons` table.
- The File tab shows a JSON file with one name and value per line, indented and in colors, and names every hidden character in it.
- An icon in the picture list of a token no longer shows below or in place of its main picture.
- The link card of a token shows the same picture as its page, and its icon only when it has no other.
- A pasted link to a token, an address, an action or a transaction shows a card with its own words and picture.
- Every address, token, block, action, contract and transaction the explorer shows leads to its own page, on the chain it belongs to.
- The Actions box of the home page shows how many actions are pending, as a link to the Mempool page.
- Every text link of the explorer has one look, blue and underlined, from one rule in `web/src/links.css`; the footer and the bubbles keep their own look.
- The name of an action under Latest Actions on the home page is a bubble and no longer a link.
- Long source and test files are split into smaller parts without a change in what they do.
- A file under Published information on a token page is a link to the file's own page, and its name shows once.
- A network fee that is not known is left out of the transaction page and null in the API, no longer shown as 0.
- The text beside a token's link card names the supply and the maximum supply, and says of the maximum whether it is locked.

## [1.0.14] - 2027-01-01

- The Links tab of a token lists the links of that token, and `/api/links/{token}/token` answers them.
- The overview of an address shows what to send, a receipt and the payment box side by side, and its dispensers below over the full width.
- The overview works for an address with any number of dispensers, coins and tokens.
- A drop-down with a search chooses the coin or token to send on the overview, also with the keyboard alone.
- The receipt of the overview adds up every token a payment buys and keeps the total in view.
- The list of dispensers on the overview has a search, a filter by what they take, an order and pages.
- "Choose this one" sets the coin or token and the amount, and brings the page back to the payment box.
- The overview opens with the lowest price at which something sells, or with the price in dollars where no price is fixed.
- An amount without a sure result keeps the QR code and the address of the overview, after a sentence that says so and offers the largest amount that is sure.
- The overview shows the whole address in every state.
- The overview says above the QR code when a dispenser that the payment buys from expires within a day.
- A phone shows what of a payment is lost before the QR code of the overview.
- A dispenser of the overview that is not for sale now shows no price.
- Each dispenser that is closing says since when and after which time it closes, in `closing`.
- A dispenser that is closing says in about how many minutes and blocks, and around what time, it closes.
- The page of a closing dispenser whose time is over no longer shows how to pay and says that it can close with any of the next blocks.
- The dispenser page names no exact amount while an older dispenser may take the payment, and says so before the QR code.
- The dispensers page opens with one wide box: the totals of every network, and a small entry per network below.
- The dispensers page says which network did not answer and shows no total while a network is still counting.
- The dispensers page opens the first leaderboard tab that has dispensers, and its leaderboards fill the width on a phone.
- The list of all dispensers no longer cuts block numbers, token names and prices.
- A dispenser page no longer shows "0 purchases left" in green.
- The leaderboards of the dispensers and tokens pages have their tabs directly on the page, like an address or token page.
- The dispensers and tokens pages no longer have their own chain switch; the chain setting in the gear menu decides.
- An address such as /BTC/dispensers or /BTC/tokens opens the page with every chain.
- The leaderboard of the tokens page has a tab "Tokens by chain" with the number of tokens, the most held and the newest token of each chain.
- The button that leads to a dispenser says "View dispenser".
- The chart "Dispenses per week" stays inside its card with two years of weeks.
- Token artwork fills the width of its card, opens in a full screen view and shows "Loading artwork" until it is there.
- The list of dispensers takes `address`, `accepts`, `sells` and `order` to read the dispensers that take payments at one address.
- A new read at `/api/dispensers/accepted` counts the open dispensers of an address for each coin or token they accept.
- The published description of a token keeps its line breaks, and a very long one opens with "Show all".
- The details of a token link the JSON file that its description names.
- Keep dispenser list pages complete with a 20 MB cache and sequential retries after shared failures.

- Reduce dispenser read load with bounded caching, direct status filtering and shared request deadlines.

- The dispenser page shows the payment on the right, starting with the QR code, and its warnings on the left under the details.
- The QR code of a dispenser holds the address and the exact amount, or only the address when the visitor chooses so.
- The QR code of a dispenser without an exact coin amount holds only the address.
- The QR code of a dispenser stays dark on light in the dark theme, so that scanners can read it.
- A warning on the dispenser page no longer moves the amount, the address or the QR code on a wide screen.
- The dispenser page shows the QR code, the amount and the address only while its own answer and the list of the address both say that it can be bought.
- The dispenser page and the overview of an address check again every minute while they are seen, and show nothing to pay after three minutes without a new answer.
- The overview of an address keeps what the visitor typed and chose over every new check, and counts an amount only in the currency it was typed for.
- The overview says above the QR code when a dispenser that the payment buys from is closing.
- The page of a dispenser that is newer than the oldest 100 open ones at its address says that it is not checked there, without a button to try again.
- The QR code, its choice and the address to copy look and work the same on the page of a dispenser and on the overview.
- The note about the exact rate of a dollar price stands with the other warnings under the details.
- A very long amount no longer breaks the overview of an address.
- An address such as /BTC/dispensers keeps its query and its anchor when it opens the page with every chain.
- The dispenser page shows a larger QR code, and its two boxes stand below each other on narrow screens.
- The dispenser page and the overview use each new answer as soon as it arrives, so a closed dispenser shows nothing to pay at once.
- The checks of the dispenser page and the overview end after 20 seconds and when the page is left, and only one round runs at a time.
- The dispenser page and the overview call a dispenser unchecked when the answer about its limits, its price or its currency is incomplete.
- The dispenser page keeps a warning that only one of its two answers holds.
- The overview reads how many decimals a token has, takes no amount with more, and shows nothing to pay while it does not know them.
- The overview counts at most 9,007,199,254,740,991 purchases at one dispenser for one payment, as the chain does, and shows what is left over.
- The overview finds the smallest payment for a chosen dispenser at once, whatever the stock of older ones.
- The page of all dispensers of an address shows the payment on the right, starting with the QR code, and its warnings on the left under the details.
- The QR code on that page holds the address and the amount from the calculator, or only the address when no certain amount is entered.
- The page of all dispensers of an address starts with what the visitor sends and how much, and shows right below what exactly that payment buys.
- Where an address takes several currencies, each can be chosen with its icon, and the result, the QR code and the amount follow.
- A click on a dispenser there sets the smallest amount that reaches it, or says what the payment buys instead.
- Badges on each dispenser there replace its warnings: limited buyers, closing, expires soon, price in dollars and few left.
- Whoever pays with a token reads beside the address to send that token and not the coin.
- The page of a dispenser that shares its address leads to the overview when an older one may take the payment first.
- A click on the address under the QR code of a dispenser or of an address copies it.
- A dispenser paid in coin says that waiting coin payments are not shown, and warns when five or fewer purchases are left.
- Waiting payments sent by the dispenser's own address no longer raise a warning.
- The overview names no price or payment address for dispensers that take payments at another address.
- The overview of an address that only owns dispensers says when only the oldest 100 were checked.
- Dispenser pages show no payment details when the age of the newest block is unknown.
- A dispenser waiting for a new price says that a payment may buy nothing.
- The calculator says in plain words what a payment buys from.
- Dispenser pages warn when a list decides who may buy, and say "Not for sale" when a list blocks the payment address.
- Dispenser pages show payment details only after every check has answered, and offer to try again after a failed one.
- The overview calculates in the order the chain serves and says when a payment cannot be calculated.
- The overview leaves out expired dispensers and warns shortly before one expires.
- The overview and the dispenser page read only the open dispensers of an address.
- Dispenser pages warn when the newest known block is hours old or the page has been open for ten minutes.
- Dispenser lists and the dispenser read return the expiration in force and who may pay.
- The dispenser list of an address accepts `open=1` for dispensers that are open or being cancelled.
- The overview no longer suggests a higher amount to include another dispenser.
- The overview warns that an overpayment is not returned, and lists show a dollar-priced dispenser's price instead of "0 BTC".
- View in every list of dispensers opens the dispenser's own page, and lists of dispenser events link their dispenser to it.
- The dispenser page has a button to its transaction, and the transaction of a valid dispenser has a button to its page.
- An address that takes payments for dispensers has a button to everything for sale there.
- The overview of an address that only owns dispensers links them and no longer asks for a payment to that address.
- The overview and the dispenser page count only the dispensers that take payments at the address.
- A dispenser link that ends in an address opens everything for sale at that address.
- A dispenser that takes no payments says so and no longer shows a QR code or an amount to send.
- A dispenser paid in a token names that token as its price instead of the coin.
- The overview counts a dispenser that sells a token's ownership as one purchase.
- Dispenser pages speak of dispensers and purchases everywhere.
- A dispenser priced in dollars shows its dollars and about how much coin that is, and no longer "0 BTC" or an exact amount.
- A dispenser page counts the open dispensers of its address and says when there are none.
- A dispenser page warns when older dispensers, a buyer list, a cancellation or waiting payments can leave a payment without effect.
- A dispenser link that names another action no longer asks for a payment.
- Pages say when an address has more dispensers than they read.
- The price check covers dispensers whose cancellation still waits.
- Landing page leaderboards fit a phone.
- File upload pages list the tickers of their linked tokens in the top details box.
- Address pages show correct XCHAIN dollar values and write small values without exponents.
- Show how many validators agreed on the XCHAIN fee price and when, and explain an empty Prices tab.
- Address pages show a dash instead of 0 for a token without a market price.
- Show a recipient of a send or airdrop to several addresses its own amount and destination in that address's history.
- Answer the transaction state API with a new `confirmed` state for a mined transaction that holds no XChain action.
- Add a `confirmations` field to the transaction state API, set only for the `confirmed` state.
- Allow more live connections from one address.
- Add a setting that runs the explorer as a display-only copy on a read-only database replica.
- Refuse a block height from the address tracker unless it is a whole number of zero or more.
- The preflight route takes the transaction's outputs as `feeOutputs` and passes them to the indexer.
- Token pages keep the line breaks of a description and show a plain text description on Overview.
- Overview loads a token file that the description links on the same chain, such as action:7.
- Long names, links and texts stay inside the token page at every screen size.
- Read the dollar price of BTC, LTC and DOGE from the newest price round, and leave it out when no current price is known.
- A malformed or oversized token file no longer breaks or slows its token page, and token icons and media stored on the chain show again.
- The page of a file upload has a File tab that shows and downloads the file.
- The raw file API answers `FILE_NO_CONTENT` for a file published without any content.
- The Validators page leaves the full node capability out of its coverage card for now.
- Raise ws to 8.23.4 and js-yaml to 4.3.3 for their security repairs.

## [1.0.13] - 2026-12-28

### Added

- The web app shows a transaction that is waiting, or mined but not yet read, on its own page.

### Changed

- Armed ATTEST_CHAIN_RESPONSE_END on BTC:testnet at 169121.
- Armed METERED_SIZE_LIMIT_ACTIVATION on BTC:mainnet at 982272.
- Armed METERED_SIZE_LIMIT_ACTIVATION on LTC:mainnet at 3238988.
- Armed METERED_SIZE_LIMIT_ACTIVATION on DOGE:mainnet at 6520420.
- Armed METERED_SIZE_LIMIT_ACTIVATION on BTC:testnet at 169121.
- Armed METERED_SIZE_LIMIT_ACTIVATION on LTC:testnet at 5206175.
- Armed METERED_SIZE_LIMIT_ACTIVATION on DOGE:testnet at 68219171.
- Armed VM_ALLOCATION_METER_ACTIVATION on BTC:mainnet at 982272.
- Armed VM_ALLOCATION_METER_ACTIVATION on LTC:mainnet at 3238988.
- Armed VM_ALLOCATION_METER_ACTIVATION on DOGE:mainnet at 6520420.
- Armed VM_ALLOCATION_METER_ACTIVATION on BTC:testnet at 169121.
- Armed VM_ALLOCATION_METER_ACTIVATION on LTC:testnet at 5206175.
- Armed VM_ALLOCATION_METER_ACTIVATION on DOGE:testnet at 68219171.
- Armed VM_NATIVE_DEPTH_ACTIVATION on BTC:mainnet at 982272.
- Armed VM_NATIVE_DEPTH_ACTIVATION on LTC:mainnet at 3238988.
- Armed VM_NATIVE_DEPTH_ACTIVATION on DOGE:mainnet at 6520420.
- Armed VM_NATIVE_DEPTH_ACTIVATION on BTC:testnet at 169121.
- Armed VM_NATIVE_DEPTH_ACTIVATION on LTC:testnet at 5206175.
- Armed VM_NATIVE_DEPTH_ACTIVATION on DOGE:testnet at 68219171.
- Armed ATOMIC_FEE_RATE_POLICY_ACTIVATION on BTC:mainnet at 982272.
- Armed ATOMIC_FEE_RATE_POLICY_ACTIVATION on LTC:mainnet at 3238988.
- Armed ATOMIC_FEE_RATE_POLICY_ACTIVATION on DOGE:mainnet at 6520420.
- Armed ATOMIC_FEE_RATE_POLICY_ACTIVATION on BTC:testnet at 169121.
- Armed ATOMIC_FEE_RATE_POLICY_ACTIVATION on LTC:testnet at 5206175.
- Armed ATOMIC_FEE_RATE_POLICY_ACTIVATION on DOGE:testnet at 68219171.
- Armed CHUNK_REVEAL_POLICY_ACTIVATION on BTC:mainnet at 982272.
- Armed CHUNK_REVEAL_POLICY_ACTIVATION on LTC:mainnet at 3238988.
- Armed CHUNK_REVEAL_POLICY_ACTIVATION on DOGE:mainnet at 6520420.
- Armed CHUNK_REVEAL_POLICY_ACTIVATION on BTC:testnet at 169121.
- Armed CHUNK_REVEAL_POLICY_ACTIVATION on LTC:testnet at 5206175.
- Armed CHUNK_REVEAL_POLICY_ACTIVATION on DOGE:testnet at 68219171.
- Armed CPFP_DESCRIPTOR_PARITY_ACTIVATION on BTC:mainnet at 982272.
- Armed CPFP_DESCRIPTOR_PARITY_ACTIVATION on LTC:mainnet at 3238988.
- Armed CPFP_DESCRIPTOR_PARITY_ACTIVATION on DOGE:mainnet at 6520420.
- Armed CPFP_DESCRIPTOR_PARITY_ACTIVATION on BTC:testnet at 169121.
- Armed CPFP_DESCRIPTOR_PARITY_ACTIVATION on LTC:testnet at 5206175.
- Armed CPFP_DESCRIPTOR_PARITY_ACTIVATION on DOGE:testnet at 68219171.
- Keep the header search box usable at every window width, opened by its glass on phones.
- Show a transaction from broadcast until it is indexed, with its decoded action and recipients.
- Show a page for a block that is mined but not indexed yet.
- Put the raw action data on one line in the header of transaction and action pages.
- Load the recipients of an action only when its Credits tab opens.
- Page every list by the rows setting of the page header.
- Show sends in the mempool list the way the homepage does.
- Order the homepage blocks by time across all coins.
- Name mainnet checkpoints without a coin.
- Show the XCHAIN price in each coin, converted from USD.
- Show the match archive card, with its anchored rows link, on web anchor pages.
- Port anchored archive row-root pages into the Explorer web app.
- Deliver new mempool actions to live explorer pages within one polling second.
- Expose whether a deploy source and code-hash chunk group has been consumed.
- Refresh the locked `semver` development dependency to 7.8.6.

## [1.0.10] - 2026-12-22

### Changed

- Move the mainnet anchor row-root activation heights earlier so single-transaction anchors switch on sooner.

## [1.0.9] - 2026-12-21

### Added

- Added provable anchor row pages and an anchor rows route backed by mirrored anchored row-root batches.
- The action proof tab explains why a proof was refused.
- Explorer status reports unavailable, stale, empty or unfinalized hub checkpoint and price sources for configured decoders and oracle markets only.
- A transaction's state reads as unconfirmed, confirmed and indexing, or indexed at `/{COIN}/api/tx_state/{HASH}`.
- Mined transactions waiting for the indexer are listed at `/{COIN}/api/pending`, with an address form.
- The websocket sends `TX_CONFIRMED` and `TX_INDEXED` frames on the mempool and address channels.
- The web app has a shared live websocket client and pending-state loaders.
- The mempool, transaction and address pages show mined transactions while XChain indexes them.

### Changed

- Set the anchor row-root activation heights for the 1.0.9 roll.
- The mempool feed refreshes every 2 seconds instead of every 15.
- Action and transaction header icons match the action type.

### Fixed

- Mirrored anchored leaves whose row key the row does not derive are refused.
- Show times for list rows whose time is an ISO string, such as node telemetry.
- Show checkpoint times on the State Checkpoints page.
- State checkpoint lists return every checkpoint through the standard paged response.
- Telemetry reads can stay on the box hub schema when checkpoints use a validator hub.
- MESSAGE action pages label the payload coin as the recipient network.
- Index-backed paged API lists can cross the 100,000-row positional boundary with scalar or composite keyset cursors.
- The mempool feed keeps a decoder reply that is a few seconds old instead of failing the request.
- A state request for an indexed transaction no longer fails.
- The transaction, mempool and address pages reach the indexed view when the live websocket is refused.
- The home activity cards reach their oldest pages without requesting an offset past the API cap.

## [1.0.5] - 2026-12-17

### Changed

- Bitcoin chain-era attestation responses are unarmed on mainnet in the shared gate registry.

## [1.0.4] - 2026-12-15

### Changed

- The vendored coin files carry the BTC 980,200 and DOGE 6,498,500 mainnet genesis and its hashes.

## [1.0.3] - 2026-12-14

### Changed

- The example config documents the decoder API endpoint keys.

## [1.0.2] - 2026-12-10

### Changed

- Move the release to version 1.0.2.

## [1.0.0] - 2026-12-05

### Added
- Build-time platform release facts are shown on the About page.
- The About page allows normal chain lag.
- Static About, API, Privacy and Terms pages are added.

### Changed
- A keyed, rate-limited exact EXECUTE fee quote route is served.
- The site shell is rebuilt with task-based menus, folder tabs, ranked header search, a settings dropdown and a unified footer.
- Chain filtering, rows per page, time display and token media preferences are honored across the site.
- Multi-chain list routes and paging are added across markets, orders, staking, tokens, governance and more.
- Registry-backed list pages, detail templates and shared cells are added.
- Action pages and action detail descriptions are added.
- A live Explorer style guide and a style lint gate are added.
- The web CI job is required and pinned to the Ubuntu 24 LTS runner.
- The OpenAPI lock is rebuilt and web API paths use the endpoint registry.

### Fixed
- Identity aggregate counters are corrected.
- Not-found pages and unmatched coin paths are routed properly.
- Token icons render beside token names and on action tables.
- Order list columns and links are fixed.
- Address portfolio balances are pageable.
- Transaction network fees are shown.
- Transaction actions are paged and link to action pages.

### Security
- FILE inflate work is bounded and hub configs are no longer served.
- Pending and poll values are escaped and video embeds are sandboxed.
- Relay pings and batch notifications are gated and WebSocket replies are capped.
- WebSocket address snapshots are bounded.
- The vendored jQuery and Moment libraries are upgraded to their patched releases.
- Log scrubbing now covers headers objects and more secret shapes.

## [0.28.0] - 2026-11-22

### Added
- Added multipart FILE action details, assembly state and raw-file serving with integrity-checked streaming pages.
- Added wallet, price and native history reads under a dedicated rate bucket.
- Showed the action status reason on action pages and explained zero-fill DISPENSE statuses.

### Changed
- Expanded multipart details to 65,535 parts and streamed inflation through a bounded two-pass reader.

### Fixed
- Hardened JSON-RPC and HTTP errors, request timeouts, concurrency slots and fair upstream egress budgets.
- Kept drained hub mirrors available through reconnects and answered hub outages with a typed 503 and bounded retries and logging.
- Measured coin status in parallel under deadlines and kept decoder health reads inside a shared rate budget.
- Refused malformed filters, limit values and percent-encoded paths with clear 400 responses instead of server errors.
- Marked only transient indexer failures as retryable and relayed Retry-After to clients.

### Security
- Updated vulnerable runtime and development dependencies, including undici, express, ws, zod, qs, serialize-javascript, minimatch and the bundled Font Awesome.

## [0.27.0] - 2026-11-01

### Added
- The explorer now shows archive checkpoint validators and the publisher electorate on anchor details, and exposes the checkpoint rules digest.

### Changed
- Armed this release's testnet gates, verifies superseding checkpoints, and requires VM consensus epoch 8 for simulation.
- Database reads now fail closed at a client-side deadline.
- Armed ARCHIVE_ROLLCALL_PRESENCE_ACTIVATION on BTC:testnet at 158557.
- Armed ARCHIVE_ROLLCALL_PRESENCE_ACTIVATION on LTC:testnet at 4949697.
- Armed ARCHIVE_ROLLCALL_PRESENCE_ACTIVATION on DOGE:testnet at 68035864.
- Armed CHECKPOINT_SUPERSEDE_ACTIVATION on BTC:testnet at 158557.
- Armed CHECKPOINT_SUPERSEDE_ACTIVATION on LTC:testnet at 4949697.
- Armed CHECKPOINT_SUPERSEDE_ACTIVATION on DOGE:testnet at 68035864.
- Armed ADMIT_CHAIN_MARGIN_ACTIVATION on LTC:testnet at 4949697.

### Fixed
- WebSocket subscribe and catch-up refusals now reply with clean errors, WELCOME reports the live block tip, and repeated entities subscribe once.
- Hub mirror attest barriers now open on their own table certificate.
- WebSocket catch-up, subscriptions, rollback and mempool change detection were corrected so clients see consistent updates.
- Request bodies are parsed more strictly, and security headers were tightened.
- Batch, proof and replay finality views were corrected.

## [0.26.2] - 2026-10-21

### Changed
- Released with the testnet arming patch; this component carries no code change.
- Updated the Node base image to 22.23.4, which fixes ten Node security issues.

## [0.26.1] - 2026-10-21

### Added
- Published whether address list items accept any coin in the status report.
- Mounted POST /:coin/api/feequote with the preflight body ceiling.

### Fixed
- Treated an active replica halt as stale on every surface.
- Raised follow-redirects to its patched release for two new advisories.

## [0.26.0] - 2026-10-20

### Added
- Routed valid lifecycle edits to entity feeds.

### Changed
- Split rollcall routes by chain.
- Synced the hub-mirror state_checkpoints index on chain, network and snapshot block.
- Led the home description with any blockchain and named X-Bridge in the home and about copy.

### Fixed
- Showed a pending broadcast's message in the transaction page action row.
- Fixed lifecycle frame duplication, phase cursors and the card renderers.

## [0.25.0] - 2026-10-18

### Added
- Added a pending transaction fallback to the mempool.

### Changed
- Retired the copied price, archive, index map and relay gates.
- Synced the anchor checkpoint sequence, unstake journal and capability proof gate rows from the shared registry.
- Documented the contract execution responses in the OpenAPI schema.

### Fixed
- Gated BET detail reads on the edit table being available.

## [0.24.0] - 2026-10-17

### Added
- Added list APIs for roll-call, cross execute, bet lifecycle and bridge actions, with keyset paging on API list routes.
- Added an isolated token content viewer behind a configured origin.
- Added token bridge panels, search routing and new address, token, block and validator filters.

### Changed
- Mirrored hub schema version 10 and vendored the hub mirror convergence and barrier bounds.
- Cached per-tip list totals, block action counts and the fee schedule, and set Cache-Control from one route table.
- Bound the listeners to loopback by default and loaded only the scripts each page uses.
- Armed ORDER_MATCH_PRICE_CROSS_ACTIVATION on BTC:testnet at 156908.
- Armed ORDER_MATCH_PRICE_CROSS_ACTIVATION on LTC:testnet at 4927400.
- Armed ORDER_MATCH_PRICE_CROSS_ACTIVATION on DOGE:testnet at 68005165.
- Armed REMOTE_TOKEN_ADMISSION_ACTIVATION on BTC:testnet at 156908.
- Armed REMOTE_TOKEN_ADMISSION_ACTIVATION on LTC:testnet at 4927400.
- Armed REMOTE_TOKEN_ADMISSION_ACTIVATION on DOGE:testnet at 68005165.

### Fixed
- Made every list page and feed page complete and in order, and refused malformed paging and path values.
- Kept the websocket feed exactly once across short fetches, reorgs, first polls and reconnects.

## [0.23.0] - 2026-10-11

### Added
- Added the mirror admission margin gate and rendered BET feed list edits and settlement anchors in action feeds.
- Added XPOLICY and LIST_SHARE action detail panels and bare API list routes.
- Reported hub consensus hash drift in status and returned the dispenser pointer in dispense details.

### Changed
- Refused unstamped hub mirror payloads and lowered the explorer rate limit defaults.
- Made websocket subscribe batches all-or-nothing and the backpressure action row atomic.
- Armed ANCHOR_EMPTY_FOLD_REJECT_ACTIVATION on BTC:testnet at 156230.
- Armed ANCHOR_EMPTY_FOLD_REJECT_ACTIVATION on LTC:testnet at 4912984.
- Armed ANCHOR_EMPTY_FOLD_REJECT_ACTIVATION on DOGE:testnet at 67989993.
- Armed COOLDOWN_MATURITY_ESCROW_REVERSAL_ACTIVATION on BTC:testnet at 156230.
- Armed COOLDOWN_MATURITY_ESCROW_REVERSAL_ACTIVATION on LTC:testnet at 4912984.
- Armed COOLDOWN_MATURITY_ESCROW_REVERSAL_ACTIVATION on DOGE:testnet at 67989993.
- Armed DISPENSER_REFILL_POLICY_ACTIVATION on BTC:testnet at 156230.
- Armed DISPENSER_REFILL_POLICY_ACTIVATION on LTC:testnet at 4912984.
- Armed DISPENSER_REFILL_POLICY_ACTIVATION on DOGE:testnet at 67989993.
- Armed ATTEST_RELAY_RESPONSE_DEADLINE_ACTIVATION on BTC:testnet at 1791804379.
- Armed ATTEST_RELAY_RESPONSE_DEADLINE_ACTIVATION on LTC:testnet at 1791804379.
- Armed ATTEST_RELAY_RESPONSE_DEADLINE_ACTIVATION on DOGE:testnet at 1791804379.
- Armed BRIDGE_ROW_FIELDS_TERMINAL_ACTIVATION on BTC:testnet at 156230.
- Armed BRIDGE_ROW_FIELDS_TERMINAL_ACTIVATION on LTC:testnet at 4912984.
- Armed BRIDGE_ROW_FIELDS_TERMINAL_ACTIVATION on DOGE:testnet at 67989993.
- Armed ADMIT_CHAIN_MARGIN_ACTIVATION on DOGE:testnet at 67989993.
- Armed ATTEST_BATCH_HEAD_STATE_HASH_ACTIVATION on BTC:testnet at 156230.
- Armed ATTEST_BATCH_HEAD_STATE_HASH_ACTIVATION on LTC:testnet at 4912984.
- Armed ATTEST_BATCH_HEAD_STATE_HASH_ACTIVATION on DOGE:testnet at 67989993.

### Fixed
- Rewound the websocket change detector to the fork point so same-height reorg replacements reach clients.
- Decoded UTC-literal DATE and DATETIME values as UTC on non-UTC hosts.
- Rendered malformed price, poll and anchor attestation payloads with explicit markers.

## [0.22.4] - 2026-10-05

### Changed
- Synced the hub mirror copies of the bridge policy, oracle match call, price landing and lifecycle code with the indexer.
- Synced the gate registry shared rows with the indexer copy.

## [0.22.0] - 2026-10-04

### Added
- Added HUB_SEED_URLS resolution and per-chain hub selectors for explorer mirrors.

### Changed
- Accepted hub seed lists from checkpoints while retaining pinned hub compatibility.
- Updated the vendored mirror client for content-keyed drains, failover moves, and admission barriers.
- Armed ORACLE_ROUND_TIME_ACTIVATION on BTC:testnet at 155158.
- Armed ORACLE_ROUND_TIME_ACTIVATION on LTC:testnet at 4907593.
- Armed ORACLE_ROUND_TIME_ACTIVATION on DOGE:testnet at 67966647.

## [0.21.3] - 2026-10-03

### Added
- Added selectable themes, reusable presentation components, and rich live-page components.
- Added shared-list mirror support and list detail rendering.
- Displayed list names and descriptions in list and action views.
- Displayed each hourly attestation batch as one line.

### Changed
- Restored separate token activation sentinels for each testnet chain.
- Armed ANCHOR_BUNDLE_ORDER_ACTIVATION on BTC:testnet at 155001.
- Armed ANCHOR_BUNDLE_ORDER_ACTIVATION on LTC:testnet at 4906040.
- Armed ANCHOR_BUNDLE_ORDER_ACTIVATION on DOGE:testnet at 67962387.
- Armed PRICE_V1_CANONICAL_ACTIVATION on BTC:testnet at 1791061097.
- Armed PRICE_V1_CANONICAL_ACTIVATION on LTC:testnet at 1791061097.
- Armed PRICE_V1_CANONICAL_ACTIVATION on DOGE:testnet at 1791061097.
- Armed STAKE_WEIGHT_COLLATION_ACTIVATION on BTC:testnet at 155001.
- Armed STAKE_WEIGHT_COLLATION_ACTIVATION on LTC:testnet at 4906040.
- Armed STAKE_WEIGHT_COLLATION_ACTIVATION on DOGE:testnet at 67962387.
- Armed ANCHOR_FOLD_ACTIVATION on BTC:testnet at 155001.
- Armed ANCHOR_FOLD_ACTIVATION on LTC:testnet at 4906040.
- Armed ANCHOR_FOLD_ACTIVATION on DOGE:testnet at 67962387.
- Armed ARCHIVE_SECTION_VERDICT_STATE_HASH_ACTIVATION on BTC:testnet at 155001.
- Armed ARCHIVE_SECTION_VERDICT_STATE_HASH_ACTIVATION on LTC:testnet at 4906040.
- Armed ARCHIVE_SECTION_VERDICT_STATE_HASH_ACTIVATION on DOGE:testnet at 67962387.
- Armed LIST_META_ACTIVATION on BTC:testnet at 155001.
- Armed LIST_META_ACTIVATION on LTC:testnet at 4906040.
- Armed LIST_META_ACTIVATION on DOGE:testnet at 67962387.

### Fixed
- Used exact decimal arithmetic for amounts, supplies, prices, bet pools, and stakes.
- Escaped on-chain text, validated request identifiers, and refused unsafe link schemes.

## [0.21.1] - 2026-10-01

### Added
- Added selectable themes, reusable presentation components, and rich live-page components.
- Added shared-list mirror support and list detail rendering.

### Changed
- Restored separate token activation sentinels for each testnet chain.
- Armed the testnet release train at BTC 154566.
- Armed testnet mirror admission producers at BTC 154234, LTC 4903068 and DOGE 67936053.
- Armed testnet mirror admission consumers at BTC 154291, LTC 4903291 and DOGE 67936888.
- Armed the testnet anchor attestation barrier at BTC 154291.
- Armed testnet token bridges at BTC 154567, LTC 4903068 and DOGE 67951140.
- Armed testnet token policy inheritance at BTC 154567, LTC 4903068 and DOGE 67951140.

### Fixed
- Used exact decimal arithmetic for amounts, supplies, prices, bet pools, and stakes.
- Escaped on-chain text, validated request identifiers, and refused unsafe link schemes.

## [0.21.0] - 2026-09-29

### Added
- Added selectable themes, reusable presentation components, and rich live-page components.

### Changed
- Restored separate token activation sentinels for each testnet chain.
- Retyped legacy mirror timestamps to the DATETIME columns the indexer uses.
- Armed the testnet release train at BTC 154566.
- Armed testnet mirror admission producers at BTC 154567, LTC 4903068 and DOGE 67951140.
- Armed testnet mirror admission consumers at BTC 154614, LTC 4903291 and DOGE 67952082.
- Armed the testnet anchor attestation barrier at BTC 154614.
- Armed testnet token bridges at BTC 154567, LTC 4903068 and DOGE 67951140.
- Armed testnet token policy inheritance at BTC 154567, LTC 4903068 and DOGE 67951140.

### Fixed
- Used exact decimal arithmetic for amounts, supplies, prices, bet pools, and stakes.
- Escaped on-chain text, validated request identifiers, and refused unsafe link schemes.

## [0.20.1] - 2026-09-23

### Fixed
- Re-slid BTC/DOGE testnet activations with LTC inert; canonical admission is non-throwing, and INERT legacy-signature mismatches stay on the invalid-row path.


### Added
- List rows mark what a reader cannot judge at a glance: a multi-recipient send, a multi-leg destroy and a batch carry a count badge that opens the legs or members under the row, and a batch member names its batch.

## [0.20.0] - 2026-09-17

### Changed
- The hub-mirror client moves to schema v7 with admission-height columns on seven mirror tables.
- Activation modules and identity pins now follow the consolidated consensus layout.
- The bridge and policy barrier twin matches the indexer implementation.

### Fixed
- Token detail reads adapt to the connected replica schema.
- XBRIDGE detail renders against replicas created before bridge tables existed.

## [0.19.0] - 2026-09-16

### Added
- Bridge and policy panels render on the token and action pages.
- The token read serves the four bridge columns.

### Changed
- The schema-mirror changelog states the hub-first roll order.
- Audited transitive packages move to their patched releases (lockfile only).
- Restructured under the platform code-structure standard (feature directories, snake_case files, split test suites, restored comments); consensus identity byte-identical and pinned.

## [0.18.0] - 2026-09-11

### Changed
- The vendored hub-mirror client is resynced to the indexer canonical and now carries price_batching_floor_activation.js, which the client requires, with the twin guard pinned to the sync script's client file list.

### Fixed
- Markets, orderbooks and order detail list a token traded against the chain's native coin, labelling that side by the coin symbol, and the WebSocket market snapshot returns real prices instead of an empty object.
- The validators endpoint derives `hub_status` by merging the manual registry with the gossiped capability roster, so a staked validator on a live federation no longer reads as unregistered.

## [0.17.0] - 2026-09-10

### Added
- History and transaction rows for DEPLOY, EXECUTE, DEPOSIT and WITHDRAW carry the contract's recorded name and version, so a wallet can label them "Name vX (C:COIN:n)".
- Contracts carry their declared name, description and version everywhere they are shown, the contracts list filters by name, and global search finds a contract by a word from its name or description.

### Changed
- The hub connector accepts only an array of endpoint URLs; the unused host+port form is removed and a non-array argument now throws instead of building an `http://undefined:undefined` endpoint.
- The vm-query consensus pin moves to VM epoch 4, so a rebuilt explorer simulates instead of answering VM_QUERY_VM_DRIFT to every call.
- The checkpoint readers move out of `db.js` into their own module.

### Fixed
- The integration and conformance tiers take the database credentials for the app under test from the fixture, so they follow it to a shared venue server instead of connecting as the container fixture user.
- The integration fixture uses the CI venue's shared MariaDB when the venue publishes one, instead of failing to bind a port that server already holds.
- Market chart renderers moved into the main bundle, so a chart fragment carries no inline script and the market page raises no CSP violation.
- A null or absent entity id is refused before it reaches the attestation, address and staking API requests.
- A snapshot fan-out that arrives mid fan-out is queued instead of dropped.
- A client-driven unsubscribe is acknowledged with an UNSUBSCRIBED frame per targeted channel.
- A validator PRICE batch on the prices list is described by its round window and pair count instead of a row of nulls.
- ATTEST expiries link back to their request and injected callback across the lifecycle, action and list pages.
- The transaction page ships an empty panel manifest matching the zero tab controls it carries.
- A hub stale verdict is logged once per transition, as the hub wrote it, instead of as malformed.

## [0.16.0] - 2026-09-08

### Added
- `POST /{COIN}/api/balances` and `POST /{COIN}/api/coinpay_obligations` read up to 20 addresses in one request, answering the same bodies as the per-address reads keyed by address, behind their own rate limit (`EXPLORER_BATCH_RATE_LIMIT_RPM`).
- A ROLLCALL action detail exposes the gates list a v1 roll call carried.
- A security test pins the eight rate-limit environment variables and their code defaults against `deploy/rate-limits.conf`, so a limiter added without a pin or a default that moves without the drop-in fails at test time.
- Every rate limiter logs one counter line per window when it refuses requests, naming the limiter, the count and the knob to raise, so an operator can see a 429 happening.

### Changed
- The app-wide rate-limit ceiling test reads the knob's resolution wherever api.js puts it instead of a `limit:` line, so a relocated default cannot pass unread.

### Fixed
- `/api/action/{index}` answers 404 for an index the chain has no action at, instead of a 200 with every field null.
- The code chunk that completes a chunked deploy shows the constructor gas it paid and its deploy card below the chunk rows, instead of ending at the code slice.

## [0.15.3] - 2026-09-08

### Added
- The action detail of a chunked DEPLOY reports which action deployed the contract and whether the assembly is still pending.

## [0.15.2] - 2026-09-07

### Fixed
- The custom-content frame on a token page no longer grows without bound after Load Content (its height report is applied exactly, echoes are ignored, and resizes are capped per load), and `media-src` is declared so external video and audio sources load on token pages and inside that frame.

## [0.15.1] - 2026-09-07

### Changed
- A coin whose indexed tip has fallen behind is served with a freshness marker (response headers, a `freshness` body field, `stale` on `/status`, `stale: true` on WebSocket frames) and a delayed-data banner on every page, instead of every data route answering 503; `EXPLORER_STALE_FAIL_CLOSED=1` restores the refusal.

## [0.15.0] - 2026-09-07

### Added
- Collectibles gallery, rich list and governance overview pages, with list and detail pages composed from the shared component layer.
- Cross-chain call completion and expiry stream on an `xcall` WS channel.
- Attestation responses that have no transaction of their own are listed, timestamped from their own block.
- The poll winning option rides the list feed and is named in the detail view.
- The hub-mirror client is re-vendored for the `attestation_responses` table (schema version 5), its batch link and the mirror status accessor.
- A freshness-alert script (`bin/check-explorer-freshness.sh`) for cron that mails the operator when any non-regtest coin is stale-gated or its replica carries an active sync halt.
- The testnet4 tip-gate drop-in (`deploy/tbtc-tip-gates.conf`) is version-controlled: it widens TBTC's future-skew and age gates so a legally future-stamped tip cannot 503 a healthy chain.
- A rate-limit drop-in (`deploy/rate-limits.conf`) pins all eight origin limits explicitly, so a production host's numbers do not depend on which build is deployed.

### Changed
- The app-wide rate limit defaults to 1080 per minute and the proof and checkpoint-verify limits to 90, sized to a measured five-address wallet session with headroom.
- The proxy-hop setting moves to `src/trustProxy.js`, so the address the rate limiters key on is covered by a request-level test instead of a source check.
- `bin/vendor-vm.sh check` keys its one write on an absent vendored `src/` tree instead of an unreadable version string, so a drifted copy is reported as drift rather than silently repaired and passed.

### Fixed
- The `getData` result cache and the network-totals cache are keyed to the indexed tip, so a cached balance cannot outlive its block.
- A self-syncing coin with no hub endpoint is refused instead of serving a frozen mirror.
- A malformed checkpoint id or a non-numeric block id is rejected before it reaches the database.
- An empty search renders an empty-state page instead of firing four 404ing feeds.
- Responses carrying mutable lifecycle fields stay out of the no-TTL action cache.
- Tx-less actions appear in the feed, reached through the action's own block index.
- The dispensers list serves the lifecycle state and a truthful escrow.
- The roll call detail block has a card config and reads the client as composed.
- The config-secrets read asks the hub for unredacted values and warns once when a response comes back redacted.
- mariadb moved off the cleartext-credential advisory range with the floor pinned in the dependency gate.

### Changed
- The home and about pages are modernized and the developers card points at the XChain SDK.
- The db reader hotspot is split into action-list, market and staking modules.
- The vendored coin registry is resynced from the hub.

## [0.12.0] - 2026-08-30

### Added
- Roll call actions render on the action pages.

### Fixed
- The MariaDB connector moves to 3.5.3, closing three high-severity advisories against the pinned 3.5.2.
- All Activity and the per-block action list show every action, including those that move no ledger entry.
- Price rounds decode on the action detail page instead of rendering as dashes.
- Evictions appear in the unstakes listing.
- The transaction page renders an empty action list rather than reading a hash as an index.

### Changed
- Service logging routes through the shared log shim, one line per console call.

## [0.11.0] - 2026-08-25

### Added
- The bundled consensus pin is verified at API boot, so a host carrying a drifted coin registry halts instead of serving from it.
- The hub-served coin consensus hashes are cross-checked against the local registry, logging a mismatch as a transport-integrity signal.
- Mempool data is read live from each coin's decoder API when an endpoint is configured, so explorers serving from synced replicas can show pending transactions.
- The network API and homepage report the node's total unconfirmed count beside the XChain unconfirmed count, linked to the mempool page.
- The status endpoint says why the indexer trails and when the wait clears, so a deliberate pause for a block stamped in the future is no longer indistinguishable from a stuck indexer.

### Changed
- The mempool page uses the same Block / Time / Action / Details columns as history, showing when each pending action was first seen.
- Updated the BTC mainnet validator reward pool address.
- Moved the BTC, LTC and DOGE testnet genesis start points forward to just under the live chain tip and regenerated the consensus pin, so the public testnet launches with no pre-announcement test history.

### Fixed
- The icon resolver now only treats a TIS data_ref as a reference when it matches the on-chain action grammar, so attacker-chosen token metadata can no longer swap in a different cached image or leave an icon permanently unresolved.
- A malformed or repeated pagination start parameter no longer breaks the request; it now falls back to the beginning of the list instead of erroring.
- Mempool counts and feeds now include only action-carrying rows, instead of every pending transaction the node's mempool holds.
- Cumulative log-shipper metrics are now registered as counters instead of gauges, so rate-based monitoring queries over them are no longer undefined.

## [0.10.0] - 2026-08-18

### Added
- New State Checkpoints, Price Rounds, Contract Delegations, Coinpay Settlements and Coinpay Obligations pages, each linked from the menu.
- A checkpoint detail page showing its roots and signers, with signature verification behind a button.
- The Fees page now shows the live gas schedule and can request a fee quote.
- SPV proof widgets on the address, action, validators and contract pages.
- A public API route for a single state checkpoint.
- New Actions, Mempool, Order Matches and Swap Matches pages, each linked from the menu.
- Public API routes for block lists, search, and project rosters, which previously only the site's own pages could reach.
- File lookups by name, and a matching database index.
- History rows now name the BATCH they belong to, so clients can group a batch's actions.
- The lists API returns the LIST memo.
- Detail pages for validators, XCALLs, attestations, polls and anchors, with the composition endpoints behind them, so records the explorer already listed can be read whole.
- Seven read surfaces for platform data that had none: contract emissions per contract, vote delegations, per-validator attestation counters, the historical capability electorate, reorg history, anchor reward attestations, and a per-block commitments section.
- A slash proposals page and API, presenting each row as a labelled unadjudicated accusation rather than a verdict, and failing loud instead of rendering an empty table when the hub cannot be reached.
- A staking panel on the address page with positions, cooldown countdowns, the reward and COLLECT trail, and both slash families; it hides itself on an address with no staking activity.
- The explorer's visual decisions live in a loadable theme token file, with theme directories served as static assets.
- The OpenAPI spec spells out the two-form search contract.

### Changed
- The escrow locked-balance leaf is armed on testnet from genesis, keeping the client's activation constant level with the fleet; mainnet is unchanged.
- The contract state sub-root is armed from genesis on every testnet, matching the indexer twin; mainnet is unchanged.
- Project banners on token pages now span the full content width below the Token and Market Information cards, and a project's official-token count moved from a table row into an ownership banner there.
- The Data menu's categories are reordered so each row's columns are similar heights, with green section headers and more space between rows.
- Font Awesome is now self-hosted from the bundled Free package at `/fontawesome`, so icons work on every deployment with no CDN, account, or configuration.
- Six Pro-only icon names were replaced with Free equivalents, enforced by a new unit test.
- The Content Security Policy allows Cloudflare's RUM beacon so proxied deployments load without console errors.

### Removed
- The Font Awesome kit route, the vendored kit loader, and the `EXPLORER_FONTAWESOME_*` environment variables.

### Fixed
- The Actions, Order Matches and Swap Matches feeds returned rows their pages could not render; a new test requires every registered feed to have a row mapping and forbids orphaned mappings.
- Checkpoint lists could not page past a fixed window on long chains, and the public checkpoint endpoint grouped the whole table with no bound; both now share one query that needs neither.
- A project lookup returned its ticker in upper case, so the value it handed back did not work when used again in a URL.
- The checkpoint detail page showed "not found" for checkpoints that exist, because it never received the block height from the URL; a new test pins every detail route against the list of types the client reads.
- The checkpoint detail page also misread the response shape of single-record API routes.
- Coinpay obligations showed their expiry as a block link, when the value is a timestamp.
- The checkpoint, checkpoint-range, checkpoint-verify and balance-proof routes ran at the platform-wide request cap instead of a proof-tier one.
- The fee schedule and the two fee-quote routes ran uncapped, now that a page can call them.
- The Coinpay feeds returned rows the page could not render, because neither had a row mapping.
- The Swap Matches route served the Swaps page, and the Markets route was declared twice.
- The Cross-Chain Matches page requested a misspelled endpoint and always rendered empty; a new test pins every page's endpoint to a registered route.
- The mempool endpoint returned nothing unless filtered by address or token.
- The API reference omitted the contract-call endpoint, because its generator and coverage test only understood GET routes.
- A token whose icon is named by an on-chain scheme is resolved instead of being marked permanently icon-less, and the re-stale predicate that reaches those rows no longer selects descriptions the resolver rejects, which had let attacker-chosen text re-stale forever.
- One shared summary projection feeds transaction rows, history rows and BATCH members, so a field lands on every surface at once, and a settled swap shows its terminal state.
- `/api/status` no longer clamps an unknown decoder lag to zero and reports a synced signal it cannot support.
- DESTROY detail reads one row per leg, LIST detail reads the memo column the feed already reads, and the mempool window is ordered and window-aware so a saturated read cannot emit false removals.
- The hub-config delta consumer refuses a regressed watermark.
- The validator detail route was missing from the client's query allowlist, so an existing validator rendered as "not found"; the route guard now covers every detail page instead of only the checkpoint one.
- The XCALL lifecycle and the slash row shape render from valid rows on both pages, and a vote poll's finalization detail renders.
- A missing hub method is reported as its own error rather than as an outage.
- The market counter-tick resolves instead of printing undefined.
- Mirror push generation is fenced against being lowered.
- Code-review round fixes across the API and UI (two rounds, 21 files).
- SIGTERM drains rather than dropping in-flight requests.

### Security
- Raised the brace-expansion and js-yaml dependency floors and the advisory guards that pin them.

## [0.9.0] - 2026-08-14

First release of the XChain Platform release train. Every component in the train
now shares one platform version, so "XChain 0.9.0" names an exact, reproducible
set of software rather than a rough era.

### Changed
- Adopted the platform version stream. This component moves from `1.15.5` to
  `0.9.0`. **The number is lower but the release is newer**: the platform stream
  starts at 0.9.0 for the testnet series, and 1.0.0 is reserved for mainnet.

<!-- ------------------------------------------------------------------------
     Versions BELOW this line are this component's own legacy stream, from
     before the release train. They are kept for history and are NOT comparable
     to the platform versions above: a higher legacy number is an older release.
     ------------------------------------------------------------------------ -->

## [1.15.5] - 2026-08-13

### Fixed
- Oracle-price and price-snapshot reads now resolve through the mandatory checkpoint schema, since both tables are hub-mirror only and never replicate to a serving node.
- A BATCH feed member no longer hands raw attacker-supplied base64 to the action-detail renderer.
- The cross-chain call barrier now carries its own grace margin instead of borrowing the match margin under a comment that misdescribed the producer pattern.
- Status now drops a coin whose newest indexed block breaches the staleness wall clock, returning 503 COIN_DATA_STALE distinct from COIN_NOT_AVAILABLE.
- The checkpoint verifier now mirrors the SDK's fail-closed guard, so a post-flag-day rootless checkpoint no longer verifies.
- ATTESTATION_REQUEST and ATTESTATION_RESPONSE joined VALID_TYPES, so narrowing the attestation channel by phase no longer rejects the whole subscribe.
- Raw gated-file, checkpoint-response and checkpoint-range OpenAPI operations now describe their real request params and response envelopes instead of inheriting generic defaults.
- Stake-weighted quorum now rejects a validator entry with a missing or non-numeric weight instead of lowering the quorum denominator.
- BET oracle fees now render as oracle fees rather than a protocol-fee object.
- The WebSocket ticks subscription filter no longer silently no-ops on the actions channel.
- Corrected a protocol-constants header that claimed a cross-repo tripwire which does not exist.
- Added a lint over the generated golden statements for the unstable-hotspot renderer.
- Lockfile engines.node now matches the manifest ceiling, so a reinstall cannot silently resolve on an unsupported Node version.
- DISPENSER action detail now honours the list-edit delay, so allow/block-list changes stay withheld until the delay elapses instead of reading as instantly active.
- ANCHOR action detail now renders the elected publisher and the publisher-attestation quorum for reward-derivation anchors, which were persisted but never selected or displayed.
- WS subscribe params.fields is now validated, finality defaults read the vendored coin registry, and the checkpoint parity guard escalates under required siblings.

### Added
- Armed the three BTC-anchored activation copies (checkpoint commitment, EQUIV header, stake-weighted quorum) in lockstep with the indexer/hub twins.
- Contract page renders the full on-chain source with syntax highlighting, a server-verified hash badge, copy button, extracted method list, and constructor params.
- Added a read-only contract simulation endpoint (sandboxed, default off) with a Read Contract UI on the contract page.
- getContract now serves the contract's declared ABI block plus a wallet handoff target.
- Write Contract card: per-method forms whose Open in Wallet button deep-links into the wallet.
- Hub connector now sends an API key when configured.
- Added a self-synced hub-mirror mode: the explorer can maintain its own local copy of the hub-mirror tables, removing the hard requirement for a co-located hub DB.
- Validator-capability and governance pages now read over hub JSON-RPC with a short TTL cache, falling back to the legacy co-located schema when no hub endpoint is configured.
- Added a mirror staleness surface with a status endpoint, lag annotations, and opt-in fail-closed lag gating.

### Fixed
- Vendored hub-mirror client re-synced: self-synced mirrors now converge correctly when the hub re-broadcasts its ANCHOR back-fill.
- The WebSocket server now uses a shared BigInt-safe stringifier so catch-up/replay messages carrying BigInt DB columns no longer throw and get silently swallowed at the socket boundary.
- Dispenser, order, and swap queries now keep the paging cursor column last; the client's fixed-index reads were realigned to match.
- getConfig on an unknown network again returns the chain identity with an empty address map instead of throwing.

## [1.15.4] - 2026-07-16

### Fixed
- proofServer now routes checkpoint authoring through the shared stake-weighted quorum predicate, fixing an authoring-side quorum collapse.
- WS TOKEN_UPDATE now spreads the full token info so its shape matches SNAPSHOT.
- getActionDetails now renders compact summaries for every action type, with a humanized-name fallback so no action type renders blank.

## [1.15.2] - 2026-06-20

### Added
- Status now reports indexer sync position alongside the existing block index map.
- Added a configuration template enumerating every environment variable the explorer reads, with safe defaults and inline comments.
- Each per-coin database connection pool now sets a query timeout to prevent hung connections on slow or lock-blocked queries.
- Status now surfaces the chain-to-decoder pipeline gap per coin, polling each decoder's health check in parallel.
- Closed six REST exposure gaps, including new cross-chain match/settlement endpoints and a contract delegations list endpoint.
- Status now reports hub-config fetch time and age so operators can detect a stale hub-config cache.
- The stakes/validators list-page projection now carries stake lifecycle fields without per-row detail fetches.
- Message read paths now expose the destination coin so cross-chain messages are distinguishable in every API response.
- The validators list query now selects stake lifecycle fields, matching the stakes list query.
- Status now reports decoder tip and lag per coin so a stalled indexer is visible from the status surface.
- Fee queries now select the unified-gas columns added for the newer fee version.
- The DISPENSER action-detail query now resolves and exposes the address that triggered a cancellation.
- Added full explorer coverage for PRICE actions, including list/detail queries and REST endpoints.
- Block queries now join and resolve the contract hash alongside the existing hashes.
- The ATTEST list/stream surface now exposes the resolved fee payer across every read path.
- The ATTEST query surface now exposes payload and callback params across every reading query.
- Every ADDRESS read path now exposes the dispenser ownership preference in the list query, action detail, history projection, and web UI.
- Every dispenser query now resolves and exposes the oracle address backing a fiat-priced dispenser.
- Added a README operator note documenting columns that standalone databases must add before deploying this build.

### Changed
- Extracted the inline gated-files raw query from the route layer into a named accessor.
- Pinned the MariaDB driver to an exact version for byte-identical installs across operator nodes.
- Pinned mathjs to an exact version to keep consensus-relevant bignumber math identical across services.
- Renamed two internal handler methods to match SDK counterparts.
- Migrated the rate-limit config from a deprecated option to its canonical replacement.
- The hub connector now polls incrementally using a watermark, transferring only the changed delta instead of a full config tree every cycle.
- The hub connector now understands the hub's updated response shape and records a sequence number for change detection.
- The API rate limit is now tunable via an environment variable.
- Aligned the MariaDB driver range used across the platform.
- Aligned mutation-testing dev dependencies to restore a single platform-wide baseline.
- When every hub endpoint is unreachable on a config-refresh tick, the config loader now logs an error before serving the last-known-good cache.
- Dependency installs are now reproducible: the lockfile is committed and the Docker image installs from it.

### Fixed
- The client-side address validator now performs full checksum verification instead of checking string length alone.
- Two action-detail branches now return real settlement fields instead of an empty shell.
- The hub connector now records per-endpoint failure detail for operator-facing diagnostics without changing its return contract.
- The hub connector no longer treats a reachable-but-degraded hub as unreachable.
- The WebSocket WELCOME message now advertises the attestation global channel, matching what the server actually accepts.
- The periodic hub config refresh now starts after the explorer instance is fully initialized so its config-changed listener is registered before the first tick fires.
- The hub JSON-RPC client now starts each endpoint pass at the last responder instead of always starting from the first endpoint.
- Icon, raw-file, and relay error responses now return a consistent JSON error envelope matching every other explorer endpoint.
- Fee-quote and fee-schedule error responses now return the standard error envelope only, dropping extra flags that appeared on no other error response.
- DISPENSER list-edit activation status is now derived from the latest indexed block time instead of the host's wall clock, matching the indexer's consensus check exactly.
- Updated the integration-test schema fixture to match the current indexer schema.
- The SWEEP transaction-detail query now selects the correct per-primitive flags instead of a removed column.

### Removed
- Removed a no-op dependency that Node's built-in module always overrides.

### Security
- The checkpoint verify endpoint now reflects stake-weighted quorum when active instead of a simple count-based quorum.
- Pinned a dependency to exclude versions affected by two denial-of-service advisories.
- Pinned another dependency to exclude a version affected by an XSS advisory.

## [1.15.1] - 2026-05-28

### Removed
- Removed a stray debug log call from the explorer web UI client script.

## [1.15.0] - 2026-05-28

### Added
- The hub connector now retries the hub endpoint pass with configurable exponential backoff so the explorer survives startup races when the hub is still booting.
- Successful hub configs are now persisted to a local cache; when the hub is unreachable at startup, the explorer loads this cache and starts in degraded mode instead of coming up with zero coins.
- Added a restart policy for the explorer service in the Docker Compose file.
- Added unit tests covering hub-unreachable startup, disk-cache fallback, sync-tick error handling, and connector retry behavior.

### Fixed
- A hub outage during the periodic config sync tick no longer raises an unhandled promise rejection; it now logs a warning and keeps serving the in-memory config cache.
- A transient hub blip during a sync tick no longer tears down a working in-memory config.

## [1.14.0] - 2026-04-07

### Added
- Added an endpoint to look up the public key for an address from the decoder database.
- Added a database method for querying the decoder's public-key table.

## [1.13.1] - 2026-04-06

### Changed
- Moved the coverage badge to its own line in the README for cleaner formatting.

## [1.13.0] - 2026-04-06

### Added
- Added VM contract endpoints and explorer routes.
- Added deposit/withdrawal endpoints and explorer routes.
- Added staking/validator endpoints and explorer routes.
- Added HTML pages for contracts, contract detail, executions, execution detail, deposits, withdrawals, and validators.
- Added twelve new database query methods for the new table types.
- All new endpoints follow the existing SDK-compatible paths and explorer route pattern.

## [1.12.1] - 2026-04-05

### Changed
- Moved the mutation-test config into the test directory.
- Updated the mutation-test npm scripts to reference the new config path.

## [1.12.0] - 2026-04-03

### Added
- Added a WebSocket API for real-time event streaming.
- Added the WebSocket server modules powering it.
- Added channel-based subscriptions with per-client filters.
- Added batch entity subscriptions.
- Added order lifecycle events.
- Added swap lifecycle events.
- Added dispenser lifecycle events.
- Added entity update events.
- Added a welcome message with server info, latest indexes, limits, and supported channels.
- Added a subscription confirmation with echoed request ID and resolved filters.
- Added reconnect catch-up with a completion event.
- Added snapshot-on-subscribe for balances, token info, market data, and dispenser state.
- Added client rate limiting, per-IP connection limits, and backpressure detection.
- Added a two-tier idle timeout: short for zero-subscription clients, none for subscribed clients.
- Added structured WebSocket logging.
- Added a frontend WebSocket client with auto-reconnection, catch-up, and a connection status indicator.
- Added the database queries the WebSocket layer needs.
- Added unit tests for the WebSocket modules.
- Added an npm script for running WebSocket tests.
- Added WebSocket configuration environment variables.
- Updated the content security policy to allow WebSocket connections.

## [1.11.0] - 2026-04-02

### Added
- Added API and explorer endpoints for COINPay data.
- Added database query methods with address/block search support.
- Added custom WHERE and offset handling for obligation address searches.

## [1.10.0] - 2026-04-02

### Added
- Added a comprehensive regression test suite across three priority tiers.
- Added regression test infrastructure reusing integration DB setup.
- Added the regression npm scripts.

## [1.9.0] - 2026-04-02

### Added
- Added a chaos engineering test suite across five failure categories.
- Added chaos test infrastructure with a fault-injecting proxy.
- Added the chaos npm scripts.

## [1.8.0] - 2026-04-02

### Added
- Added mutation testing infrastructure targeting the core modules.
- Added mutation-killing unit tests for the utility module.
- Added mutation-killing unit tests for the database module's cache helpers.

### Changed
- Improved the utility module's mutation score substantially.
- Increased the total unit test count.

## [1.7.0] - 2026-04-01

### Added
- Added a performance test suite using a load-generation tool.
- Added performance seed data with blocks, transactions, actions, and assorted records.
- Added an npm script for the performance suite.
- Added a batch order-info lookup method to eliminate a query-count blowup in the orderbook.
- Added LRU cache helpers for immutable data caching.

### Fixed
- Refactored the query runner to manage its own connection lifecycle locally, eliminating a race condition where concurrent requests could clobber each other's database connections.
- Increased the connection pool limit to support concurrent traffic.
- Replaced a per-block query loop with a single batched query.
- Replaced a per-order lookup loop with a single batched lookup.
- Parallelized independent count queries in search.
- Replaced an offset-multiplication pagination pattern with proper SQL OFFSET so high-page requests no longer fetch all preceding pages.
- Added LRU caches for repeat immutable lookups.

## [1.6.0] - 2026-04-01

### Added
- Added a security test suite across six files.
- Added a utility function for defense-in-depth integer validation.
- Added an npm script for the security suite.

### Fixed
- Parameterized offset SQL values to prevent SQL injection via string concatenation.
- Disabled redirect-following on the relay handler to prevent redirect-based SSRF bypass of the IP blocklist.
- Removed a custom version header and a redundant CORS header, and gated runtime/debug logging behind a debug flag.
- Gated database/SQL error messages behind a debug flag; production logs show generic messages only.
- Added an explicit request-body size limit.
- Changed trust-proxy handling to trust only the first hop, preventing header spoofing.
- Added a whitelist check for dynamically constructed table names.

## [1.5.0] - 2026-04-01

### Added
- Added a boundary test suite across seven files.
- Added a boundary seed fixture with edge-case token supplies.
- Added the boundary npm scripts.

### Fixed
- Clamped API pagination parameters to safe ranges to prevent negative SQL LIMIT errors and unbounded queries.
- Escaped LIKE wildcard characters in search input to prevent wildcard injection.
- Extended the SSRF blocklist to cover IPv6-mapped IPv4, IPv6 link-local, and decimal IP patterns.
- Fixed a falsy-zero bug in offset SQL generation so a zero action index correctly generates offset clauses.
- Added a finite-number guard on parsed offset values for defense-in-depth.

## [1.4.0] - 2026-04-01

### Added
- Added an end-to-end test suite across four files.
- Added an E2E seed fixture with large-integer tokens, sum-verification tokens, and multi-action blocks.
- Added an E2E database setup helper reusing integration test infrastructure.
- Added an npm script for the E2E suite.

## [1.3.0] - 2026-04-01

### Added
- Added a smoke test suite across six files, split between dependency-free unit checks and checks that need a live database.
- Added the smoke npm scripts.

## [1.2.0] - 2026-04-01

### Added
- Added an integration test suite covering actions, single-item endpoints, status/network, markets, paging, error handling, response format, pagination boundaries, and special endpoints.
- Added test infrastructure: a Docker Compose test database, schema from the indexer DDL, and baseline seed data.
- Added shared app/database lifecycle test helpers.
- Added an HTTP assertions dev dependency.
- Added the integration npm scripts.

## [1.1.0] - 2026-04-01

### Fixed
- Fixed a duplicate method definition in the database module where one definition silently overrode the other.
- Fixed a 503 response for unsupported coins that was being overwritten to 400 by a subsequent null-data guard.
- Fixed an IPv6 SSRF bypass in the relay handler where bracket-wrapped loopback addresses were missed.
- Fixed a no-op pagination cap that was immediately overwritten by a later calculation.

### Added
- Added a comprehensive unit test suite across twelve files.
- Added test fixtures for mock configs, database results, and query argument factories.
- Added test framework dev dependencies.
- Added the core npm test scripts.
