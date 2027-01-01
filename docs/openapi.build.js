#!/usr/bin/env node
/*
 * Copyright © 2025–2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 * Licensed under the GNU Affero GPL v3.0 or later; see LICENSE.md.
 * A commercial license is available - contact legal@dankest.llc.
 *
 * Generates docs/openapi.json (OpenAPI 3.1) for the explorer's public REST API.
 *
 * ROUTES below mirrors the `api` table in src/XChainExplorer.js, including the
 * bare list aliases derived by the resolver, plus the special pre-wildcard
 * routes registered in setupUrls(). The unit test
 * test/unit/http/openapi_coverage.test.js fails if the two drift apart, so edits to
 * either side must land together. The /{COIN}/explorer/* datatable routes are
 * an internal surface for the web UI and are intentionally NOT documented.
 *
 * This is the one published spec: /openapi.json serves it and the interactive
 * docs page (src/content/js/swagger-initializer.js) loads it. Typed 200 bodies
 * come from docs/openapi.schemas.js, keyed by each route's db method.
 *
 * Run: node docs/openapi.build.js   (regenerates docs/openapi.json in place)
 */
const fs = require('fs');
const path = require('path');
const { COMPONENT_SCHEMAS, KEYSET_FIELDS, responseSchema } = require('./openapi.schemas.js');
const { PAID_AT_PARAMETERS } = require('./openapi.dispensers_paid_at.js');
const { WALLET_RANGE_ROUTES } = require('./openapi.wallet_routes.js');
const STATS_FRAGMENTS = [
    require('./openapi.stats_activity.js'),
    require('./openapi.stats_addresses.js'),
    require('./openapi.stats_blocks.js'),
    require('./openapi.stats_contracts.js'),
    require('./openapi.stats_dispensers.js'),
    require('./openapi.dispensers_paid_at.js'),
    require('./openapi.stats_executions.js'),
    require('./openapi.stats_markets.js'),
    require('./openapi.stats_orders.js'),
    require('./openapi.stats_prices.js'),
    require('./openapi.stats_rewards.js'),
    require('./openapi.stats_staking.js'),
    require('./openapi.stats_swaps.js'),
];
const { api } = require('../src/explorer/routes/api_methods.js');
const { supportsBareApiList } = require('../src/explorer/request/resolve_route.js');
const { KEYSET_METHODS } = require('../src/db/query_sql/keyset.js');
const { listLimitMax } = require('../src/db/method_tables.js');

const COINS = ['BTC', 'TBTC', 'RBTC', 'LTC', 'TLTC', 'RLTC', 'DOGE', 'TDOGE', 'RDOGE'];

const ANCHOR_ROW_SCHEMA = {
    type: 'object',
    required: ['kind', 'leaf_index', 'leaf_hash', 'row_json'],
    properties: {
        kind: { type: 'string' }, row_key: { type: ['string', 'null'] },
        leaf_index: { type: 'integer', minimum: 0 },
        leaf_hash: { type: 'string', pattern: '^[0-9a-f]{64}$' },
        row_json: { type: 'string', description: 'The exact JSON string committed by this leaf' },
    },
};
const ANCHOR_ROWS_SCHEMA = {
    type: 'object', required: ['batch', 'rows'],
    properties: {
        batch: { type: 'object', required: ['network', 'row_root', 'row_count', 'match_count'],
            properties: {
                network: { type: 'string', enum: ['mainnet', 'testnet', 'regtest'] },
                row_root: { type: 'string', pattern: '^[0-9a-f]{64}$' },
                row_count: { type: 'integer', minimum: 1 }, match_count: { type: 'integer', minimum: 0 },
                batch_seq: { type: 'integer', minimum: 0 }, author: { type: ['string', 'null'] },
                status: { type: 'string' }, anchor_txid: { type: ['string', 'null'] },
                doge_block: { type: ['integer', 'null'], minimum: 0 },
            } },
        rows: { type: 'array', items: ANCHOR_ROW_SCHEMA },
    },
};

// path, db method, {TYPE} enum (array) / fixed QUERY kind (string) / none, tag, summary
const ROUTES = [
    // ── Action history ────────────────────────────────────────────────────
    ['/{COIN}/api/addresses/{QUERY}/{TYPE}', 'getAddresses', ['block', 'address'], 'Action history', 'ADDRESS actions (address registrations)'],
    ['/{COIN}/api/airdrops/{QUERY}/{TYPE}', 'getAirdrops', ['block', 'address', 'token'], 'Action history', 'AIRDROP actions'],
    ['/{COIN}/api/batches/{QUERY}/{TYPE}', 'getBatches', ['block', 'address'], 'Action history', 'BATCH actions'],
    ['/{COIN}/api/broadcasts/{QUERY}/{TYPE}', 'getBroadcasts', ['block', 'address'], 'Action history', 'BROADCAST actions'],
    ['/{COIN}/api/callbacks/{QUERY}/{TYPE}', 'getCallbacks', ['block', 'address', 'token'], 'Action history', 'CALLBACK actions'],
    ['/{COIN}/api/destroys/{QUERY}/{TYPE}', 'getDestroys', ['block', 'address', 'token'], 'Action history', 'DESTROY actions (token burns)'],
    ['/{COIN}/api/dividends/{QUERY}/{TYPE}', 'getDividends', ['block', 'address', 'token'], 'Action history', 'DIVIDEND actions'],
    ['/{COIN}/api/dispensers/{QUERY}/{TYPE}', 'getDispensers', ['block', 'address', 'source', 'destination', 'token', 'oracle'], 'Dispensers', 'DISPENSER actions'],
    ['/{COIN}/api/dispenser_cancels/{QUERY}/{TYPE}', 'getDispenserCancels', ['block', 'address'], 'Dispensers', 'Dispenser cancellations'],
    ['/{COIN}/api/dispenser_closes/{QUERY}/{TYPE}', 'getDispenserCloses', ['block', 'address'], 'Dispensers', 'Dispenser closes'],
    ['/{COIN}/api/dispenser_expires/{QUERY}/{TYPE}', 'getDispenserExpires', ['block', 'address'], 'Dispensers', 'Dispenser expirations'],
    ['/{COIN}/api/dispenser_edits/{QUERY}/{TYPE}', 'getDispenserEdits', ['block', 'address'], 'Dispensers', 'Dispenser edits'],
    ['/{COIN}/api/dispenses/{QUERY}/{TYPE}', 'getDispenses', ['block', 'address', 'source', 'destination', 'token', 'dispenser'], 'Dispensers', 'Dispenses (coin in, tokens out)'],
    ['/{COIN}/api/fees/{QUERY}/{TYPE}', 'getFees', ['block', 'address', 'source', 'destination', 'token'], 'Action history', 'Protocol fee payments'],
    // 'name' (by-discovery-name lookup) added alongside block/address/token (M1.7).
    ['/{COIN}/api/files/{QUERY}/{TYPE}', 'getFiles', ['block', 'address', 'token', 'name', 'gate'], 'Files', 'FILE actions, including discovery by gate ticker'],
    ['/{COIN}/api/issues/{QUERY}/{TYPE}', 'getIssues', ['block', 'address', 'token'], 'Tokens', 'ISSUE actions (token issuances)'],
    ['/{COIN}/api/links/{QUERY}/{TYPE}', 'getLinks', ['block', 'address', 'token'], 'Action history', 'LINK actions',
        { description: 'With {TYPE} token: every LINK, valid or not, that has an ISSUE of exactly this token '
            + 'on this chain as action 1 or action 2. Links of a parent or sub-token are not included.' }],
    ['/{COIN}/api/lists/{QUERY}/{TYPE}', 'getLists', ['block', 'address'], 'Action history', 'LIST actions'],
    ['/{COIN}/api/shared_lists', 'getSharedLists', null, 'Action history', 'Shared LIST directory'],
    ['/{COIN}/api/messages/{QUERY}/{TYPE}', 'getMessages', ['block', 'address', 'source', 'destination'], 'Action history', 'MESSAGE actions (encrypted messaging)'],
    ['/{COIN}/api/mints/{QUERY}/{TYPE}', 'getMints', ['block', 'address', 'source', 'destination', 'token'], 'Tokens', 'MINT actions'],
    ['/{COIN}/api/orders/{QUERY}/{TYPE}', 'getOrders', ['block', 'address', 'token'], 'Markets', 'ORDER actions (DEX orders)'],
    ['/{COIN}/api/order_expires/{QUERY}/{TYPE}', 'getOrderExpires', ['block', 'address'], 'Markets', 'Order expirations'],
    ['/{COIN}/api/order_edits/{QUERY}/{TYPE}', 'getOrderEdits', ['block', 'address'], 'Markets', 'Order edits'],
    ['/{COIN}/api/order_cancels/{QUERY}/{TYPE}', 'getOrderCancels', ['block', 'address'], 'Markets', 'Order cancellations'],
    ['/{COIN}/api/order_matches/{QUERY}/{TYPE}', 'getOrderMatches', ['block', 'address', 'token'], 'Markets', 'Order matches (fills), filtered'],
    ['/{COIN}/api/order_matches', 'getOrderMatches', null, 'Markets', 'Order matches (fills)'],
    ['/{COIN}/api/coinpays/{QUERY}/{TYPE}', 'getCoinpays', ['block', 'address'], 'Markets', 'COINPAY actions (native-coin payment legs)'],
    ['/{COIN}/api/coinpay_expires/{QUERY}/{TYPE}', 'getCoinpayExpires', ['block', 'address'], 'Markets', 'COINPAY expirations'],
    ['/{COIN}/api/coinpay_obligations/{QUERY}/{TYPE}', 'getCoinpayObligations', ['block', 'address'], 'Markets', 'Open COINPAY obligations'],
    ['/{COIN}/api/sends/{QUERY}/{TYPE}', 'getSends', ['action', 'block', 'address', 'source', 'destination', 'token'], 'Action history', 'SEND actions (token transfers)'],
    ['/{COIN}/api/sleeps/{QUERY}/{TYPE}', 'getSleeps', ['block', 'address', 'token'], 'Action history', 'SLEEP actions'],
    ['/{COIN}/api/swaps/{QUERY}/{TYPE}', 'getSwaps', ['block', 'address', 'token'], 'Markets', 'SWAP actions (peer-to-peer swaps)'],
    ['/{COIN}/api/swap_edits/{QUERY}/{TYPE}', 'getSwapEdits', ['block', 'address'], 'Markets', 'Swap edits'],
    ['/{COIN}/api/swap_expires/{QUERY}/{TYPE}', 'getSwapExpires', ['block', 'address'], 'Markets', 'Swap expirations'],
    ['/{COIN}/api/swap_cancels/{QUERY}/{TYPE}', 'getSwapCancels', ['block', 'address'], 'Markets', 'Swap cancellations'],
    ['/{COIN}/api/swap_matches/{QUERY}/{TYPE}', 'getSwapMatches', ['block', 'address', 'token'], 'Markets', 'Swap matches, filtered'],
    ['/{COIN}/api/swap_matches', 'getSwapMatches', null, 'Markets', 'Swap matches'],
    ['/{COIN}/api/sweeps/{QUERY}/{TYPE}', 'getSweeps', ['block', 'address', 'source', 'destination'], 'Action history', 'SWEEP actions'],
    // ── Prices ────────────────────────────────────────────────────────────
    ['/{COIN}/api/prices/{QUERY}/{TYPE}', 'getPrices', ['block', 'address', 'source', 'token'], 'Prices', 'PRICE oracle rows, filtered'],
    ['/{COIN}/api/prices', 'getPrices', null, 'Prices', 'PRICE oracle rows (validator COIN/FIAT + user TOKEN/FIAT)'],
    ['/{COIN}/api/price_snapshots/{QUERY}/{TYPE}', 'getPriceSnapshots', ['pair', 'round', 'status'], 'Prices', 'Federation price snapshots, filtered'],
    ['/{COIN}/api/price_snapshots', 'getPriceSnapshots', null, 'Prices', 'Federation price snapshots (PBFT-finalized rounds)'],
    ['/{COIN}/api/controllers', 'getControllers', null, 'Tokens', 'Controller bind/unbind events (programmable-policy guards on tokens + addresses)'],
    // ── Contracts ─────────────────────────────────────────────────────────
    ['/{COIN}/api/contracts/{QUERY}/{TYPE}', 'getContracts', ['block', 'address', 'source', 'name'], 'Contracts', 'Deployed contracts, filtered'],
    ['/{COIN}/api/contracts', 'getContracts', null, 'Contracts', 'Deployed smart contracts'],
    ['/{COIN}/api/contract/{QUERY}', 'getContract', 'contract', 'Contracts', 'One contract (by action index)'],
    ['/{COIN}/api/contract/{QUERY}/state', 'getContractState', 'contract', 'Contracts', 'Contract state (all keys)'],
    ['/{COIN}/api/contract/{QUERY}/state/{TYPE}', 'getContractState', 'contract', 'Contracts', 'Contract state (all keys; {TYPE} does not narrow it)'],
    ['/{COIN}/api/contract/{QUERY}/balance', 'getContractBalance', 'contract', 'Contracts', 'Contract token balances'],
    ['/{COIN}/api/contract/{QUERY}/balance/{TYPE}', 'getContractBalance', 'contract', 'Contracts', 'Contract token balances (all ticks; {TYPE} does not narrow it)'],
    ['/{COIN}/api/executions/{QUERY}/{TYPE}', 'getExecutions', ['block', 'address', 'contract'], 'Contracts', 'Contract executions, filtered'],
    ['/{COIN}/api/executions', 'getExecutions', null, 'Contracts', 'Contract executions'],
    ['/{COIN}/api/execution/{QUERY}', 'getExecution', 'execution', 'Contracts', 'One execution (by action index)'],
    ['/{COIN}/api/emissions/{QUERY}/{TYPE}', 'getEmissions', ['contract', 'execution', 'block'], 'Contracts', 'Contract action emissions, filtered'],
    ['/{COIN}/api/emissions', 'getEmissions', null, 'Contracts', 'Contract action emissions (per-contract rollup across executions)'],
    ['/{COIN}/api/deploy_chunks', 'getDeployChunks', null, 'Contracts', 'Chunked DEPLOY (v4) carriers'],
    ['/{COIN}/api/deploy_chunk_group/{QUERY}', 'getDeployChunkGroup', 'source', 'Contracts',
        'Chunk-group consumption verdict by source and code hash', { query: [{
            name: 'code_hash', required: true,
            schema: { type: 'string', pattern: '^[0-9a-fA-F]{64}$' }
        }] }],
    ['/{COIN}/api/deposits/{QUERY}/{TYPE}', 'getDeposits', ['block', 'address', 'source', 'contract'], 'Contracts', 'Contract deposits'],
    ['/{COIN}/api/withdrawals/{QUERY}/{TYPE}', 'getWithdrawals', ['block', 'address', 'source', 'contract'], 'Contracts', 'Contract withdrawals'],
    // ── Staking ───────────────────────────────────────────────────────────
    ['/{COIN}/api/stakes/{QUERY}/{TYPE}', 'getStakes', ['block', 'address', 'source'], 'Staking', 'Capability stakes, filtered'],
    ['/{COIN}/api/stakes', 'getStakes', null, 'Staking', 'Capability stakes (validator staking)'],
    ['/{COIN}/api/validators/{QUERY}/{TYPE}', 'getValidators', ['block', 'address'], 'Staking', 'Active validators and their capabilities, filtered'],
    ['/{COIN}/api/validators', 'getValidators', null, 'Staking', 'Active validators and their capabilities'],
    // Compositions, not filters: the list methods above expose only an address type, so
    // neither of these could be assembled by a caller paging the plural routes.
    ['/{COIN}/api/validator/{QUERY}', 'getValidator', 'validator', 'Staking', 'One validator by signing pubkey or address: identity, capabilities, stake, delegation and rotation history, rewards and COLLECT trail, both slash families, NODEPROOF history, attestation quality'],
    ['/{COIN}/api/staking/{QUERY}', 'getAddressStaking', 'address', 'Staking', 'One address’s staking position: stakes, cooldowns measured against the indexer tip, rewards and COLLECT trail, and both slash families'],
    ['/{COIN}/api/delegations/{QUERY}/{TYPE}', 'getDelegations', ['block', 'address', 'source', 'pubkey'], 'Staking', 'Signing-key delegations; pubkey lists the delegations holding one signing key'],
    ['/{COIN}/api/rewards/{QUERY}/{TYPE}', 'getValidatorRewards', ['address', 'source'], 'Staking', 'Validator rewards (oracle/anchor/attestation)'],
    ['/{COIN}/api/full_node_verifications/{QUERY}/{TYPE}', 'getFullNodeVerifications', ['block', 'epoch', 'pubkey', 'address'], 'Staking', 'Full-node possession-proof verdicts (NODEPROOF v0), filtered'],
    ['/{COIN}/api/full_node_verifications', 'getFullNodeVerifications', null, 'Staking', 'Full-node possession-proof verdicts (NODEPROOF v0)'],
    ['/{COIN}/api/contract_stakes/{QUERY}/{TYPE}', 'getContractStakes', ['block', 'address', 'contract'], 'Staking', 'Contract-targeted stakes, filtered'],
    ['/{COIN}/api/contract_stakes', 'getContractStakes', null, 'Staking', 'Contract-targeted stakes (STAKE v3)'],
    ['/{COIN}/api/contract_unstakes/{QUERY}/{TYPE}', 'getContractUnstakes', ['block', 'address', 'contract'], 'Staking', 'Contract unstakes, filtered'],
    ['/{COIN}/api/contract_unstakes', 'getContractUnstakes', null, 'Staking', 'Contract unstakes (UNSTAKE v1)'],
    ['/{COIN}/api/contract_delegations/{QUERY}/{TYPE}', 'getContractDelegations', ['block', 'address', 'contract'], 'Staking', 'Contract-stake delegations, filtered'],
    ['/{COIN}/api/contract_delegations', 'getContractDelegations', null, 'Staking', 'Contract-stake delegations'],
    ['/{COIN}/api/slash_events/{QUERY}/{TYPE}', 'getSlashEvents', ['block', 'address', 'contract'], 'Staking', 'Slash events, filtered'],
    ['/{COIN}/api/slash_events', 'getSlashEvents', null, 'Staking', 'Slash events'],
    ['/{COIN}/api/unstakes/{QUERY}/{TYPE}', 'getUnstakes', ['block', 'address', 'source'], 'Staking', 'Capability unstakes, filtered'],
    ['/{COIN}/api/unstakes', 'getUnstakes', null, 'Staking', 'Capability unstakes (UNSTAKE v0)'],
    ['/{COIN}/api/delegation_revocations/{QUERY}/{TYPE}', 'getStakeKeyRevocations', ['block', 'address', 'source'], 'Staking', 'Signing-key revocations, filtered'],
    ['/{COIN}/api/delegation_revocations', 'getStakeKeyRevocations', null, 'Staking', 'Signing-key revocations (DELEGATE v2/v3)'],
    ['/{COIN}/api/collects/{QUERY}/{TYPE}', 'getCollects', ['block', 'address', 'source'], 'Staking', 'Validator reward claims, filtered'],
    ['/{COIN}/api/collects', 'getCollects', null, 'Staking', 'Validator reward claims (COLLECT)'],
    ['/{COIN}/api/capability_slash_events/{QUERY}/{TYPE}', 'getCapabilitySlashEvents', ['block', 'capability', 'pubkey', 'address'], 'Staking', 'Capability equivocation slashes, filtered'],
    ['/{COIN}/api/capability_slash_events', 'getCapabilitySlashEvents', null, 'Staking', 'Capability equivocation slashes (SLASH)'],
    ['/{COIN}/api/oracle_prices/{QUERY}/{TYPE}', 'getOraclePrices', ['token', 'address'], 'Prices', 'User token/fiat oracle prices, filtered'],
    ['/{COIN}/api/oracle_prices', 'getOraclePrices', null, 'Prices', 'User token/fiat oracle prices (PRICE v1, hub-mirrored)'],
    // ── Governance ────────────────────────────────────────────────────────
    // Hub-only tables read from the mandatory co-located hub DB (no on-chain action).
    ['/{COIN}/api/validator_capabilities/{QUERY}/{TYPE}', 'getValidatorCapabilities', ['capability', 'pubkey'], 'Governance', 'Per-validator capability qualification flags, filtered'],
    ['/{COIN}/api/validator_capabilities', 'getValidatorCapabilities', null, 'Governance', 'Per-validator per-capability qualification flags (hub-owned)'],
    ['/{COIN}/api/governance_proposals/{QUERY}/{TYPE}', 'getGovernanceProposals', ['status', 'parameter', 'proposal'], 'Governance', 'Federation governance proposals, filtered'],
    ['/{COIN}/api/governance_proposals', 'getGovernanceProposals', null, 'Governance', 'Federation governance parameter proposals (hub-owned)'],
    ['/{COIN}/api/governance_votes/{QUERY}/{TYPE}', 'getGovernanceVotes', ['proposal', 'voter'], 'Governance', 'Per-validator governance votes, filtered'],
    ['/{COIN}/api/governance_votes', 'getGovernanceVotes', null, 'Governance', 'Per-validator governance votes (hub-owned)'],
    // ── Network / operational ─────────────────────────────────────────────
    // Hub-local operational tables read from the mandatory co-located hub DB (no on-chain action, no hub RPC surface).
    ['/{COIN}/api/peers/{QUERY}/{TYPE}', 'getPeers', ['validator'], 'Network', 'P2P peer roster, filtered by validator'],
    ['/{COIN}/api/peers', 'getPeers', null, 'Network', 'P2P peer roster the hub gossips with (hub-owned)'],
    ['/{COIN}/api/consensus_state/{QUERY}/{TYPE}', 'getConsensusState', ['key'], 'Network', 'Hub consensus key/value state, filtered by key'],
    ['/{COIN}/api/consensus_state', 'getConsensusState', null, 'Network', 'Hub consensus key/value state (hub-owned)'],
    ['/{COIN}/api/configs/{QUERY}/{TYPE}', 'getConfigs', ['coin', 'module'], 'Network', 'Hub config-oracle parameters, filtered by coin/module'],
    ['/{COIN}/api/configs', 'getConfigs', null, 'Network', 'Hub config-oracle parameter store (hub-owned)'],
    ['/{COIN}/api/telemetry_pings/{QUERY}/{TYPE}', 'getTelemetryPings', ['event', 'install', 'country'], 'Network', 'Anonymous node telemetry pings, filtered by event/install/country'],
    ['/{COIN}/api/telemetry_pings', 'getTelemetryPings', null, 'Network', 'Anonymous xchain-node telemetry pings (hub-owned)'],
    // VOTE token-weighted governance (polls = v0, ballots = v1, results = frozen v2 tally)
    ['/{COIN}/api/polls/{QUERY}/{TYPE}', 'getPolls', ['block', 'tick', 'status', 'source'], 'Governance', 'VOTE governance polls, filtered by block/tick/status/creator'],
    ['/{COIN}/api/polls', 'getPolls', null, 'Governance', 'VOTE governance polls (token-weighted; poll id = the creating action_index)'],
    ['/{COIN}/api/poll/{QUERY}', 'getPoll', 'poll', 'Governance', 'A single VOTE poll definition + finalization summary'],
    ['/{COIN}/api/poll/{QUERY}/results', 'getPollResults', 'poll', 'Governance', 'Frozen per-option tally for a poll (empty until finalized)'],
    ['/{COIN}/api/votes/{QUERY}/{TYPE}', 'getVotes', ['address', 'poll', 'block'], 'Governance', 'VOTE ballots, filtered by voter/poll/block'],
    ['/{COIN}/api/votes', 'getVotes', null, 'Governance', 'VOTE ballots (v1; one row per voter per poll)'],
    ['/{COIN}/api/vote_delegations/{QUERY}/{TYPE}', 'getVoteDelegations', ['tick', 'delegator', 'delegate', 'block'], 'Governance', 'VOTE v3 liquid-democracy delegations, filtered (live-only)'],
    ['/{COIN}/api/vote_delegations', 'getVoteDelegations', null, 'Governance', 'VOTE v3 liquid-democracy delegations (live-only: revoked and re-pointed rows are excluded)'],
    // ── Betting (BET) ─────────────────────────────────────────────────────
    ['/{COIN}/api/bet_feeds/{QUERY}/{TYPE}', 'getBetFeeds', ['block', 'address', 'source', 'token', 'status'], 'Betting', 'BET markets, filtered by block/oracle/wager token/status'],
    ['/{COIN}/api/bet_feeds', 'getBetFeeds', null, 'Betting', 'BET markets (parimutuel; feed id = the creating action_index)'],
    ['/{COIN}/api/bet_feed/{QUERY}', 'getBetFeed', 'bet_feed', 'Betting', 'A single BET market: terms, per-outcome pools, and the full status timeline'],
    ['/{COIN}/api/bets/{QUERY}/{TYPE}', 'getBets', ['block', 'address', 'feed', 'token', 'status'], 'Betting', 'BET wagers, filtered by bettor/market/token/status/block'],
    ['/{COIN}/api/bets', 'getBets', null, 'Betting', 'BET wagers (one row per placed bet)'],
    ['/{COIN}/api/bet_expires/{QUERY}/{TYPE}', 'getBetExpires', ['block', 'address'], 'Betting', 'BET feed expirations, filtered by block or oracle'],
    ['/{COIN}/api/bet_expires', 'getBetExpires', null, 'Betting', 'BET feed expirations'],
    ['/{COIN}/api/bet_cancels/{QUERY}/{TYPE}', 'getBetCancels', ['block', 'address'], 'Betting', 'BET feed cancellations, filtered by block or oracle'],
    ['/{COIN}/api/bet_cancels', 'getBetCancels', null, 'Betting', 'BET feed cancellations'],
    ['/{COIN}/api/bet_edits/{QUERY}/{TYPE}', 'getBetEdits', ['block', 'address'], 'Betting', 'BET feed edits, filtered by block or oracle'],
    ['/{COIN}/api/bet_edits', 'getBetEdits', null, 'Betting', 'BET feed edits'],
    ['/{COIN}/api/bet_resolves/{QUERY}/{TYPE}', 'getBetResolves', ['block', 'address'], 'Betting', 'BET feed resolutions, filtered by block or oracle'],
    ['/{COIN}/api/bet_resolves', 'getBetResolves', null, 'Betting', 'BET feed resolutions'],
    ['/{COIN}/api/oracle/{QUERY}', 'getOracleStats', 'oracle', 'Betting', 'Oracle track record for an address (v0 reputation; per-address, unbonded)'],
    // ── Cross-chain ───────────────────────────────────────────────────────
    ['/{COIN}/api/cross_chain_matches/{QUERY}/{TYPE}', 'getCrossChainMatches', ['match', 'block', 'status'], 'Cross-chain', 'Cross-chain order matches, filtered'],
    ['/{COIN}/api/cross_chain_matches', 'getCrossChainMatches', null, 'Cross-chain', 'Cross-chain order matches (hub-replicated)'],
    ['/{COIN}/api/cross_chain_settlements/{QUERY}/{TYPE}', 'getCrossChainSettlements', ['match', 'block'], 'Cross-chain', 'Cross-chain settlement legs, filtered'],
    ['/{COIN}/api/cross_chain_settlements', 'getCrossChainSettlements', null, 'Cross-chain', 'Cross-chain settlement legs'],
    ['/{COIN}/api/xcalls/{QUERY}/{TYPE}', 'getXcalls', ['block', 'contract', 'status'], 'Cross-chain', 'XCALL cross-chain call requests, filtered by block/contract/status'],
    ['/{COIN}/api/xcalls', 'getXcalls', null, 'Cross-chain', 'XCALL cross-chain call requests (VM-emitted; read-only)'],
    ['/{COIN}/api/xcall/{QUERY}', 'getXcall', 'call_id', 'Cross-chain', 'Full XCALL lifecycle by call_id (request + target execution + source callback)'],
    ['/{COIN}/api/xexecs/{QUERY}/{TYPE}', 'getXexecs', ['block'], 'Cross-chain', 'XEXEC target-chain executions, filtered by block'],
    ['/{COIN}/api/xexecs', 'getXexecs', null, 'Cross-chain', 'XEXEC target-chain executions'],
    ['/{COIN}/api/xbridges/{QUERY}/{TYPE}', 'getXbridges', ['block', 'address', 'token'], 'Cross-chain', 'XBRIDGE user and settlement legs, filtered by block, address, or token'],
    ['/{COIN}/api/xbridges', 'getXbridges', null, 'Cross-chain', 'XBRIDGE user and settlement legs'],
    // ROLLCALL is split by chain: publications are written on DOGE, epoch closes on BTC,
    // and each route answers 400 on the other chains instead of an empty page.
    ['/{COIN}/api/rollcalls/{QUERY}/{TYPE}', 'getRollcalls', ['block', 'address'], 'Staking', 'DOGE-only ROLLCALL publications, filtered by block or publisher address'],
    ['/{COIN}/api/rollcalls', 'getRollcalls', null, 'Staking', 'DOGE-only ROLLCALL publications (400 ROLLCALLS_DOGE_ONLY on other chains)'],
    ['/{COIN}/api/rollcall_closes/{QUERY}/{TYPE}', 'getRollcallCloses', ['block'], 'Staking', 'BTC-only ROLLCALL epoch closes, filtered by close block'],
    ['/{COIN}/api/rollcall_closes', 'getRollcallCloses', null, 'Staking', 'BTC-only ROLLCALL epoch closes with absence, eviction and gate-signer counts (400 ROLLCALL_CLOSES_BTC_ONLY on other chains)'],
    // ── Attestations ──────────────────────────────────────────────────────
    ['/{COIN}/api/attestations/{QUERY}/{TYPE}', 'getAttestations', ['block', 'address', 'contract'], 'Attestations', 'ATTEST requests/responses, filtered'],
    ['/{COIN}/api/attestations', 'getAttestations', null, 'Attestations', 'ATTEST v0 requests + v1 responses (incl. LLM attestations)'],
    ['/{COIN}/api/attest_validator_stats/{QUERY}/{TYPE}', 'getAttestValidatorStats', ['pubkey', 'provider'], 'Attestations', 'Per-validator per-provider ATTEST accountability counters, filtered by validator or provider'],
    ['/{COIN}/api/attest_validator_stats', 'getAttestValidatorStats', null, 'Attestations', 'Per-validator per-provider ATTEST accountability counters (fulfilled/missed/slashed + quality score)'],
    // The lifecycle composed across an attestation's legs. Expiry is DERIVED from the
    // request row's stored status, because ATTEST v2 writes no row of its own.
    ['/{COIN}/api/attestation/{QUERY}', 'getAttestation', 'attestation', 'Attestations', 'Full ATTEST lifecycle by request_id or action index (v0 request, v1 response and signatures, derived expiry, relay legs)'],
    // ── Anchors ───────────────────────────────────────────────────────────
    ['/{COIN}/api/anchors/{QUERY}/{TYPE}', 'getAnchors', ['block', 'chain', 'network', 'status'], 'Checkpoints', 'ANCHOR state checkpoints, filtered by block/chain/network/status'],
    ['/{COIN}/api/anchors', 'getAnchors', null, 'Checkpoints', 'ANCHOR state checkpoints (cross-chain quorum-signed)'],
    ['/{COIN}/api/anchor/{QUERY}', 'getAnchor', 'anchor', 'Checkpoints', 'One ANCHOR by action index or DOGE tx hash, composed with its continuation chunks, covering checkpoint, publisher election and reward-attestation trail'],
    // The cheap read of one quorum-signed checkpoint. Its /verify sibling below is a
    // separate hand-pinned route because it re-runs the signature check per call.
    ['/{COIN}/api/checkpoint/{QUERY}', 'getCheckpoint', 'block', 'Checkpoints', 'One quorum-signed state checkpoint by block height (no signature re-verification)'],
    ['/{COIN}/api/commitments/{QUERY}/{TYPE}', 'getCommitments', ['block'], 'Checkpoints', 'Per-block SPV commitments, filtered by block'],
    ['/{COIN}/api/commitments', 'getCommitments', null, 'Checkpoints', 'Per-block SPV commitments (state tree roots) with the covering checkpoint and carrying ANCHOR when present'],
    ['/{COIN}/api/anchor_reward_attestations/{QUERY}/{TYPE}', 'getAnchorRewardAttestations', ['anchor', 'block', 'pubkey'], 'Checkpoints', 'Quorum-attested ANCHOR publisher rewards, filtered'],
    ['/{COIN}/api/anchor_reward_attestations', 'getAnchorRewardAttestations', null, 'Checkpoints', 'Quorum-attested ANCHOR publisher rewards (hub-mirrored)'],
    ['/{COIN}/api/capability_snapshots/{QUERY}/{TYPE}', 'getCapabilitySnapshots', ['capability', 'block', 'pubkey'], 'Checkpoints', 'Capability snapshot electorate rows (stake weight per key per capability at a snapshot block), filtered'],
    ['/{COIN}/api/capability_snapshots', 'getCapabilitySnapshots', null, 'Checkpoints', 'Capability snapshot electorate: which signing keys carried which stake weight, per block'],
    ['/{COIN}/api/reorgs/{QUERY}/{TYPE}', 'getReorgs', ['status', 'block'], 'Checkpoints', 'Recorded chain reorgs for this coin, filtered'],
    ['/{COIN}/api/reorgs', 'getReorgs', null, 'Checkpoints', 'Recorded chain reorgs for this coin, most recent first (hub-owned)'],
    ['/{COIN}/api/slash_proposals/{QUERY}/{TYPE}', 'getSlashProposals', ['status', 'pubkey'], 'Governance', 'Federation slash proposals, filtered by status or validator pubkey'],
    ['/{COIN}/api/slash_proposals', 'getSlashProposals', null, 'Governance', 'Federation slash proposals (hub-owned). Pending rows are UNADJUDICATED accusations recorded as evidence, not findings; only a passed governance vote applies a penalty. Evidence is served as a SHA-256 hash, never verbatim'],
    // ── Core ──────────────────────────────────────────────────────────────
    ['/{COIN}/api/status', 'getStatus', null, 'Network', 'Explorer status + chain config'],
    ['/{COIN}/api/actions', 'getActions', null, 'Core', 'Recent actions (all types)'],
    ['/{COIN}/api/action/{QUERY}', 'getAction', 'action_index', 'Core', 'One action with full decoded data (by action index)'],
    ['/{COIN}/api/address/{QUERY}', 'getAddress', 'address', 'Core', 'Address summary'],
    ['/{COIN}/api/balances/{QUERY}', 'getBalances', 'address', 'Core', 'Token balances for an address'],
    ['/{COIN}/api/block/{QUERY}', 'getBlock', 'block', 'Core', 'Block summary (by height or hash)'],
    // Public mirrors of the internal /explorer feeds (M1.3/M1.4/M1.5): same getXxx
    // methods and QUERY/{TYPE} shapes as the /explorer datatable routes, so a
    // third-party caller reproduces what the web UI's list/search pages show.
    ['/{COIN}/api/blocks', 'getBlocks', null, 'Core', 'Recent blocks, each with its per-action-type counts'],
    ['/{COIN}/api/tx_state/{QUERY}', 'getTxState', 'tx_hash', 'Core', 'Transaction state across indexed, confirmed-awaiting-indexing, and mempool sources'],
    ['/{COIN}/api/pending', 'getPending', null, 'Core', 'Confirmed transactions awaiting XChain indexing'],
    ['/{COIN}/api/pending/{QUERY}/address', 'getPending', 'address', 'Core', 'Confirmed transactions awaiting XChain indexing for one address'],
    ['/{COIN}/api/home', 'getHome', null, 'Core', 'Home-page network, block, and action summaries',
        { schema: { $ref: '#/components/schemas/HomeResponse' },
          query: [{ name: 'limit', required: false,
                    schema: { type: 'integer', minimum: 1, maximum: 100, default: 100 },
                    description: 'Rows per block and history page; a larger value is clamped to 100. A value that is not a whole number of at least 1 answers 400 INVALID_LIMIT' }] }],
    ['/{COIN}/api/search/{QUERY}', 'getSearch', 'search', 'Core', 'Site-wide search: per-category match totals only (no TYPE given, so no rows)',
        { schema: { $ref: '#/components/schemas/SearchResponse' },
          description: 'Search is a deliberate two-form contract, and this untyped form is the '
            + 'counting half: it runs every category\'s match count and answers complete `totals` '
            + 'with an empty `data` array, by design, never as a missing-results fault. The totals '
            + 'are what a search UI needs first (which category tabs to offer and the count on '
            + 'each badge) before any category is chosen. To get matching rows, call the typed '
            + 'form /search/{QUERY}/{TYPE} with the category to expand.',
          query: [{ name: 'limit', required: false,
                    schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
                    description: 'Rows to return for the matched category; clamped server-side to 100' }] }],
    ['/{COIN}/api/search/{QUERY}/{TYPE}', 'getSearch', ['address', 'broadcast', 'contract', 'token', 'transaction'], 'Core', 'Site-wide search, one category: matching rows plus the same per-category totals',
        { schema: { $ref: '#/components/schemas/SearchResponse' },
          description: 'The row-returning half of the two-form search contract: `data` carries the '
            + 'matching rows for TYPE, and `totals` still carries every category\'s match count '
            + '(identical to the untyped /search/{QUERY} form), so a client can switch category '
            + 'tabs without re-running the untyped call.',
          query: [{ name: 'limit', required: false,
                    schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
                    description: 'Rows to return for the matched category; clamped server-side to 100' }] }],
    ['/{COIN}/api/credits/{QUERY}/{TYPE}', 'getCredits', ['action', 'block', 'address'], 'Core', 'Ledger credits'],
    ['/{COIN}/api/debits/{QUERY}/{TYPE}', 'getDebits', ['action', 'block', 'address'], 'Core', 'Ledger debits'],
    ['/{COIN}/api/escrows/{QUERY}/{TYPE}', 'getEscrows', ['action', 'block', 'address'], 'Core', 'Escrowed balances (orders/swaps/dispensers)'],
    ['/{COIN}/api/counts/address/{QUERY}', 'getAddressCounts', 'address', 'Core', 'Visible tab totals for one address'],
    ['/{COIN}/api/counts/token/{QUERY}', 'getTokenCounts', 'token', 'Tokens', 'Visible tab totals for one token'],
    ['/{COIN}/api/history/{QUERY}/{TYPE}', 'getHistory', ['block', 'address', 'token', 'recent'], 'Core', 'Combined action history'],
    ['/{COIN}/api/holders/{QUERY}', 'getHolders', 'token', 'Tokens', 'Holders of a token'],
    // Registered in both forms on purpose. A holders query is only ever by token,
    // but the client appends the query type to every feed url it builds, so the
    // token page asks for /holders/{TICK}/token; without this the tab 404s.
    ['/{COIN}/api/holders/{QUERY}/{TYPE}', 'getHolders', ['token'], 'Tokens', 'Holders of a token (the {TYPE} segment is always `token`)'],
    // Bare form is unfiltered (every pending action); the QUERY/{TYPE} form below
    // narrows to one address or token (M1.2).
    ['/{COIN}/api/mempool', 'getMempool', null, 'Core', 'Unconfirmed (mempool) actions from the decoder, unfiltered. PRE-VALIDATION: the indexer may still reject them; rows carry the raw decoded action string in `data` for clients to parse'],
    ['/{COIN}/api/mempool/{QUERY}/{TYPE}', 'getMempool', ['address', 'token'], 'Core', 'Unconfirmed (mempool) actions from the decoder. PRE-VALIDATION: the indexer may still reject them; rows carry the raw decoded action string in `data` for clients to parse'],
    // Typed rather than left on the property-less ObjectResponse: a monitoring
    // dashboard reads network.block to gate its checkpoint-stall alert, so a
    // producer rename or a null there must fail a contract check instead of
    // silently blinding the alert. Optional 6th element = per-route opts.
    ['/{COIN}/api/network', 'getNetwork', null, 'Network', 'Network statistics',
        { schema: { $ref: '#/components/schemas/NetworkResponse' } }],
    ['/{COIN}/api/pubkey/{QUERY}', 'getPublicKey', 'address', 'Core', 'Known public key for an address'],
    ['/{COIN}/api/project/{QUERY}', 'getProject', 'token', 'Tokens', 'Project registry roster (official tokens of a project tick)'],
    ['/{COIN}/api/projects/{QUERY}/{TYPE}', 'getProjectTokens', ['roster'], 'Tokens', 'Project registry roster, paginated list form (mirrors the explorer projects feed)'],
    ['/{COIN}/api/token/{QUERY}', 'getToken', 'token', 'Tokens', 'Token detail (supply, info, NFT/registry surfaces)'],
    ['/{COIN}/api/tokens/{QUERY}/{TYPE}', 'getTokens', ['block', 'address', 'token', 'subtoken'], 'Tokens', 'Token search'],
    // Composed product views (M5). The classification and the ranking cap are part of
    // the contract, so both are stated in the description rather than left to the page.
    ['/{COIN}/api/collectibles', 'getCollectibles', null, 'Tokens', 'Collectibles: tokens classified from their ISSUE fields as indivisible (DECIMALS=0) with a frozen ceiling (LOCK_MAX_SUPPLY). No curation is applied'],
    ['/{COIN}/api/collectibles/{QUERY}/{TYPE}', 'getCollectibles', ['block', 'address'], 'Tokens', 'Collectibles filtered by issue block or current owner'],
    // One object whose holder ranking pages by page/limit, so it takes those two alone.
    ['/{COIN}/api/rich_list/{QUERY}', 'getRichList', 'token', 'Tokens', 'One token’s holder ranking and supply stats: circulating supply, holder count, the summed balances alongside it, and the top holders (capped at the request limit, 100 max) with each holder’s percent of circulating supply. Zero balances are excluded. There is no cross-token ranking route',
        { query: [
            { name: 'page', required: false, schema: { type: 'integer', minimum: 1, default: 1 },
              description: 'Page of the holder ranking, 1 or more. A page whose first row lies past row 100000 answers 400 PAGE_TOO_DEEP; a value that is not a whole number of at least 1 answers 400 INVALID_PAGE' },
            { name: 'limit', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 100 },
              description: 'Holders per page; a larger value is clamped to 100. A value that is not a whole number of at least 1 answers 400 INVALID_LIMIT' }] }],
    ['/{COIN}/api/stats/governance', 'getGovernanceStats', null, 'Governance', 'Token poll stats for one coin: polls by state, ballots cast all time and in the last 7 days of block time, and the most recently closed poll with its per-option result, its active vote delegations and a timeline of up to 10 ballots and delegations between its opening and its close. Counts are null while the indexer builds its counters. Network parameter proposals are not included; they come from the hub'],
    ['/{COIN}/api/stats/tokens', 'getTokenStats', null, 'Tokens', 'Token leaderboards for one coin: top 10 by holder count, newest 10, top 10 by actions naming the token in the last 7 days with a per-day count, top 10 by valid dispenses, and top 10 by supply, plus the token count. Cached per coin for up to a minute', { schema: { $ref: '#/components/schemas/TokenStatsResponse' } }],
    ['/{COIN}/api/transaction/{QUERY}/{TYPE}', 'getTransaction', ['tx_hash', 'tx_index'], 'Core', 'Transaction lookup',
        { query: [{
            name: 'include', required: false,
            schema: { type: 'string', enum: ['primary_action'] },
            description: 'Set to primary_action to embed the same full action detail available from /{COIN}/api/action/{QUERY}',
        }] }],
    // ── Markets ───────────────────────────────────────────────────────────
    ['/{COIN}/api/markets', 'getMarkets', null, 'Markets', 'All trading pairs',
        { description: 'Each tick1_* and tick2_* field describes the tick named in tick1 or tick2 on the same row.' }],
    // The searched tick's slot is part of the contract, and the path name suggests the other one.
    ['/{COIN}/api/markets/{TICK1}', 'getMarkets', null, 'Markets', 'Trading pairs for one tick',
        { description: 'Every returned pair puts the searched tick in tick2, with its values in the tick2_* fields, '
            + 'and the counter tick in tick1 and tick1_*, despite the {TICK1} path name. This is the slot TICK2 '
            + 'takes in /market/{TICK1}/{TICK2}. Read the searched tick\'s price from tick2_price.' }],
    ['/{COIN}/api/market/{TICK1}/{TICK2}', 'getMarket', null, 'Markets', 'Market summary for a pair'],
    ['/{COIN}/api/market/{TICK1}/{TICK2}/history', 'getMarketHistory', null, 'Markets', 'Trade history for a pair'],
    ['/{COIN}/api/market/{TICK1}/{TICK2}/history/{ADDRESS}', 'getMarketHistory', null, 'Markets', 'Trade history for a pair, one address'],
    ['/{COIN}/api/market/{TICK1}/{TICK2}/orders', 'getMarketOrders', null, 'Markets', 'Open orders for a pair'],
    ['/{COIN}/api/market/{TICK1}/{TICK2}/orders/{ADDRESS}', 'getMarketOrders', null, 'Markets', 'Open orders for a pair, one address'],
    ['/{COIN}/api/market/{TICK1}/{TICK2}/orderbook', 'getOrderbook', null, 'Markets', 'Aggregated order book for a pair'],
];
for(const fragment of STATS_FRAGMENTS) ROUTES.push(fragment.ROUTE);

// Document the three-segment aliases resolved from filtered list declarations.
// Explicit bare routes already in the table retain their tailored summaries.
const declaredRoutePaths = new Set(ROUTES.map(route => route[0]));
for(const route of [...ROUTES]){
    if(!supportsBareApiList(api[route[0]] || [])) continue;
    const barePath = route[0].replace('/{QUERY}/{TYPE}', '');
    if(barePath == route[0] || declaredRoutePaths.has(barePath)) continue;
    ROUTES.push([barePath, route[1], null, route[3], route[4] + ', unfiltered']);
    declaredRoutePaths.add(barePath);
}

// Mirrors MAX_PREFLIGHT_PARAMS_LENGTH in src/XChainExplorer.js, which is the protocol's
// own action-payload ceiling (ENVELOPE_MAX_PAYLOAD). Declared here rather than required
// from the service so this generator keeps its zero-dependency, side-effect-free shape;
// test/unit/http/preflight_route.test.js asserts the two never drift apart.
const PREFLIGHT_PARAMS_MAX_LENGTH = 390000;

// Pre-wildcard routes registered directly on the Express app in setupUrls().
const SPECIAL = [
    ['/{COIN}/api/anchor_rows/{NETWORK}/{ROW_ROOT}', 'Checkpoints',
        'Rows committed by one form-2 archive root', null,
        { schema: ANCHOR_ROWS_SCHEMA, query: [
            { name: 'after', required: false, schema: { type: 'integer', minimum: 0 }, description: 'Exclusive leaf-index cursor' },
            { name: 'limit', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 100 } },
        ] }],
    ['/{COIN}/api/proof/anchor-row/{NETWORK}/{ROW_ROOT}/{LEAF_INDEX}', 'Checkpoints',
        'Merkle inclusion proof for one exact anchored archive row', null,
        { schema: { allOf: [ANCHOR_ROW_SCHEMA, { type: 'object', required: ['network', 'row_root', 'row_count', 'siblings'],
            properties: {
                network: { type: 'string' }, row_root: { type: 'string', pattern: '^[0-9a-f]{64}$' },
                row_count: { type: 'integer', minimum: 1 },
                siblings: { type: 'array', items: { type: 'string', pattern: '^[0-9a-f]{64}$' } },
            } }] } }],
    // The 200 is declared by hand because this route returns BYTES, not JSON, and the
    // generic default would publish a paginated ListResponse over an octet stream.
    ['/{COIN}/api/file/{ACTION_INDEX}/raw', 'Files',
        'Raw FILE bytes (gated: ciphertext as octet-stream; non-gated: inline for safe media types)',
        null,
        {
            response200: {
                description: 'Raw file bytes. A gated FILE is ALWAYS application/octet-stream '
                    + '(12-byte nonce || 16-byte AES-256-GCM authentication tag || ciphertext; '
                    + 'X-XChain-Stored-Form: encrypted). '
                    + 'A non-gated FILE is served under its declared media type when that type is render-safe '
                    + '(image/*, audio/*, video/* except image/svg+xml, application/pdf, application/json) '
                    + 'and as an application/octet-stream attachment otherwise.',
                content: {
                    'application/octet-stream': { schema: { type: 'string', format: 'binary' } },
                    '*/*':                      { schema: { type: 'string', format: 'binary' } },
                },
            },
            responses: {
                404: {
                    description: 'Unknown action index or unavailable, unconfigured or missing decoder row (NOT_FOUND), '
                        + 'unknown coin (UNKNOWN_COIN), '
                        + 'a FILE whose decoder row has null raw_data (FILE_NO_CONTENT: This file was published without any content.; Cache-Control: no-store), '
                        + 'or a multipart FILE part requested directly (FILE_PART)',
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
                },
                409: {
                    description: 'Multipart FILE is incomplete (FILE_INCOMPLETE); retry after remaining parts arrive',
                    content: { 'application/json': { schema: { allOf: [
                        { $ref: '#/components/schemas/Error' },
                        {
                            type: 'object',
                            required: ['parts_received', 'total_parts'],
                            properties: {
                                parts_received: { type: 'integer', minimum: 0 },
                                total_parts: { type: 'integer', minimum: 0 },
                            },
                        },
                    ] } } },
                },
                422: {
                    description: 'Multipart FILE assembly does not match its manifest (FILE_ASSEMBLY_MISMATCH); terminal',
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
                },
                500: {
                    description: 'Stored multipart FILE data is corrupt (FILE_PART_CORRUPT), or an unexpected read failed (SERVER_ERROR)',
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
                },
            },
        }],
    ['/{COIN}/api/bridge-invariant/{TICK}', 'Cross-chain',
        'Per-chain escrow, supply, in-flight amount, and policy sequence for a bridged token; ' +
        '{ available: false, reason } when this explorer has no hub to ask or the hub lacks the read',
        null, { schema: { oneOf: [
            { type: 'object', additionalProperties: { type: 'object' } },
            { type: 'object', required: ['available', 'reason'], additionalProperties: false, properties: {
                available: { const: false },
                reason:    { type: 'string', enum: ['HUB_NOT_CONFIGURED', 'HUB_METHOD_MISSING'] } } }
        ] } }],
    ['/{COIN}/api/bridge-transfers/{TICK}', 'Cross-chain',
        'Newest bridge transfers involving this chain and token, capped at 100 rows',
        null, { schema: { type: 'array', maxItems: 100, items: { type: 'object' } } }],
    ['/{COIN}/api/applied-policy/{TICK}', 'Cross-chain',
        'Latest inherited policy snapshot applied to this bridged token copy',
        null, { schema: { type: ['object', 'null'] } }],
    ['/{COIN}/api/feequote', 'Fees', 'Native-coin protocol fee pre-flight quote (proxied from the indexer)',
        'The same inputs are accepted as a JSON body on **POST** to this path, for params too large for a query string.',
        {
            post: {
                operationId: 'postFeeQuote',
                summary: 'Native-coin protocol fee pre-flight quote, with the inputs in a JSON body',
                description: 'Identical to the GET in inputs and result. Use it when `params` will not fit a URL, such as a large BATCH.',
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    action: { type: 'string', pattern: '^[A-Z0-9_]{1,32}$', example: 'ISSUE', description: 'Action name; checked after trimming and uppercasing, with canonical uppercase recommended' },
                                    params: { type: 'string', maxLength: PREFLIGHT_PARAMS_MAX_LENGTH, description: 'Pipe-delimited action parameters, exactly as encoded on the wire' },
                                    source: { type: 'string', maxLength: 4096, description: 'Source address the action would be sent from' },
                                    feeOutputSats: { type: 'string', pattern: '^[0-9]+$', description: 'Native-coin fee output size in sats, if already composed' },
                                },
                                required: ['action'],
                            },
                        },
                    },
                },
                responses: {
                    413: { description: 'Request body exceeds the pre-flight body limit',
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
                    429: { description: 'Too many fee-quote POSTs from this client',
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
                },
            },
        }],
    ['/{COIN}/api/feequoteexact', 'Fees', 'Exact native-coin fee quote for EXECUTE (keyed indexer proxy)',
        'Runs the indexer feequoteexact method with the explorer\'s server-side key. Only EXECUTE is accepted, and the key is never returned to the client.',
        {
            query: [
                { name: 'action', required: true, schema: { type: 'string', enum: ['EXECUTE'] },
                    description: 'Must be EXECUTE' },
                { name: 'params', required: false, schema: { type: 'string', maxLength: 8192 },
                    description: 'Pipe-delimited EXECUTE parameters, exactly as encoded on the wire' },
                { name: 'source', required: false, schema: { type: 'string', maxLength: 4096 },
                    description: 'Source address the action would be sent from' },
                { name: 'feeOutputSats', required: false, schema: { type: 'string', pattern: '^[0-9]+$' },
                    description: 'Native-coin fee output size in sats, if already composed' },
            ],
            schema: { $ref: '#/components/schemas/ObjectResponse' },
            responses: {
                429: { description: 'Exact-quote rate limit exceeded; retry after the response Retry-After interval',
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
                502: { description: 'The upstream indexer could not be reached or errored',
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
                503: { description: 'EXPLORER_INDEXER_API_KEY is not configured',
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
            },
        }],
    ['/{COIN}/api/feeschedule', 'Fees', 'Fee schedule + oracle prices (proxied from the indexer)'],
    // This entry existed in the generated openapi.json but not here, so it was
    // hand-written into the output and the next regeneration would have
    // silently dropped it. Kept in the generator instead.
    ['/{COIN}/api/oraclefeequote', 'Fees', 'Oracle usage fee quote for a Mode B dispenser (proxied from the indexer)',
        'A dispenser naming an ORACLE_ADDRESS pays the oracle operator up front as a native-coin output, sized from the escrow the action adds. Returns requiredFeeNative / requiredFeeSats / belowDust. Backed by the same computation the indexer validates with, so an output sized from this quote is accepted.'],
    // The verdict is decoupled from native-fee support: `supported` means
    // the handler actually ran, `valid` is the on-chain validity answer, and a
    // null `valid` means no verdict was produced (denied / feeExempt / busy /
    // guardInert), never "invalid".
    ['/{COIN}/api/preflight', 'Core',
        'Validity-first pre-flight of an action against the current tip (would it be accepted); proxied from the indexer',
        'Dry-runs the action against the current tip inside a forced rollback and returns its validity verdict. '
        + 'Nothing is persisted or broadcast. `valid: null` means no verdict was produced, and the sibling flag says why: '
        + '`denied` (VM actions such as DEPLOY/EXECUTE/XEXEC are not offered on this public surface, and neither is a '
        + 'BATCH carrying one as a sub-command, which reports the offending name in `deniedSubAction`), '
        + '`feeExempt` (a settlement/lifecycle action with nothing to dry-run), '
        + '`busy` (the dry-run admission window is full; retryable), or '
        + '`guardInert` (the action is a controller-bound token whose guard is never entered here, so re-check on an authenticated tier). '
        + 'A BATCH of non-VM sub-commands IS pre-flighted, and answers `subCommands`: one verdict per sub-command, in list '
        + 'order. Read that rather than the batch-level `valid`, because sub-commands are not atomic. '
        + 'The protocol fee is settled the way `feeMode` says the real transaction will, so a payer who cannot cover an '
        + 'XCHAIN-settled fee is told `invalid` here rather than after paying a miner fee; `feeTokenBalance` and '
        + '`feeAffordable` report that balance beside `xchainFee`. '
        + 'Verdicts are memoized per block height and settlement mode, so a repeat at the same tip returns `cached: true`.\n\n'
        + 'The same inputs are accepted as a JSON body on **POST** to this path. Use it for anything that will not fit a '
        + 'query string: a 250-command BATCH (the consensus maximum) runs to roughly 17,500 characters and a GET of that '
        + 'size is refused with a bare 431 by the HTTP server before any handler runs. The verdict is identical either way.',
        {
            query: [
                { name: 'action', required: true, schema: { type: 'string', pattern: '^[A-Z0-9_]{1,32}$' },
                    example: 'SEND', description: 'Action name; checked after trimming and uppercasing, with canonical uppercase recommended (aliases are resolved)' },
                // maxLength is the protocol's own action-payload ceiling, so the proxy never
                // refuses on length something the indexer would have judged. In practice a GET
                // is limited far below this by the HTTP request-line size; POST the body instead.
                { name: 'params', required: false, schema: { type: 'string', maxLength: PREFLIGHT_PARAMS_MAX_LENGTH },
                    example: '0|JDOG|1|bc1qexampleaddress', description: 'Pipe-delimited action parameters, exactly as encoded on the wire. Over a GET the practical ceiling is the HTTP request-line limit (~16 KiB including headers), not this one: POST the body for anything larger, such as a multi-hundred-command BATCH' },
                { name: 'source', required: false, schema: { type: 'string', maxLength: 4096 },
                    description: 'Source address the action would be sent from' },
                // The verdict differs by settlement mode, so the caller states which
                // one it is composing rather than the endpoint assuming the native one.
                { name: 'feeMode', required: false, schema: { type: 'string', enum: ['xchain', 'native'] },
                    description: 'How the transaction being composed will settle the protocol fee. The verdict differs: `xchain` debits the payer XCHAIN balance, `native` pays a coin output to the fee destination. Omit it to get the chain default (native on LTC/DOGE, the XCHAIN debit on BTC). Off BTC, from the `feeModeRequiredHeight` of /feeschedule on, a caller that sends neither this nor `feeOutputs` is refused with `feeModeNeeded` where XCHAIN would be taken.' },
                { name: 'feeOutputs', required: false, schema: { type: 'string' },
                    description: 'The outputs of the transaction being composed, as JSON text: `[{"address":"...","value":"0.5"}]`, value in coins, at most 100. Off BTC, from the `feeModeRequiredHeight` of /feeschedule on, they decide how the fee is paid, before `feeMode`; elsewhere they are ignored. An empty list says that no output pays the fee.' },
            ],
            schema: { $ref: '#/components/schemas/PreflightResponse' },
            responses: {
                501: { description: 'Pre-flight unavailable: no indexer API is configured for this coin/network',
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
                502: { description: 'The upstream indexer could not be reached or errored',
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
                503: null,   // the route resolves the coin itself and 404s; it never emits CoinUnavailable
            },
            // Same endpoint, different transport: the query parameters above become body
            // fields, and the response is the same PreflightResponse. It exists because the
            // largest legal input cannot be carried in a URL at all.
            post: {
                operationId: 'postPreflight',
                summary: 'Validity-first pre-flight of an action, with the inputs in a JSON body (for batches too large for a query string)',
                description: 'Identical to the GET in inputs and verdict. Use it when `params` will not fit a URL, which is the case for any large BATCH: a 250-command batch is roughly 17,500 characters and a GET that size is refused with a 431 before the handler runs.',
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    action: { type: 'string', pattern: '^[A-Z0-9_]{1,32}$', example: 'BATCH', description: 'Action name; checked after trimming and uppercasing, with canonical uppercase recommended (aliases are resolved)' },
                                    params: { type: 'string', maxLength: PREFLIGHT_PARAMS_MAX_LENGTH, description: 'Pipe-delimited action parameters, exactly as encoded on the wire' },
                                    source: { type: 'string', maxLength: 4096, description: 'Source address the action would be sent from' },
                                    feeMode: { type: 'string', enum: ['xchain', 'native'], description: 'How the real transaction will settle the protocol fee; omit for the chain default' },
                                    feeOutputs: {
                                        type: 'array', maxItems: 100,
                                        description: 'The outputs of the transaction being composed; see the GET parameter of the same name',
                                        items: { type: 'object', required: ['value'], properties: {
                                            address: { type: ['string', 'null'], maxLength: 128, description: 'Address the output pays; null for one that pays nobody' },
                                            value: { type: ['string', 'number'], description: 'Amount in coins, a plain decimal' },
                                        } },
                                    },
                                },
                                required: ['action'],
                            },
                        },
                    },
                },
                responses: {
                    413: { description: 'Request body exceeds the pre-flight body limit',
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
                    429: { description: 'Too many pre-flight POSTs from this client',
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
                },
            },
        }],
    ['/{COIN}/api/checkpoints', 'Checkpoints', 'Latest quorum-signed state checkpoints for this chain',
        null,
        { schema: { $ref: '#/components/schemas/CheckpointListResponse' },
          query: [
              { name: 'page', required: false,
                schema: { type: 'integer', minimum: 1, default: 1 },
                description: 'Page number, 1 or more' },
              { name: 'limit', required: false,
                schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
                description: 'Rows to return; clamped server-side to 1..100' },
              { name: 'sortorder', required: false,
                schema: { type: 'string', enum: ['asc', 'desc'], default: 'desc' },
                description: 'Checkpoint block order' },
              { name: 'before', required: false,
                schema: { type: 'string', pattern: KEYSET_FIELDS.next_before.pattern },
                description: 'Block-index cursor for the next page downward' },
              { name: 'after', required: false,
                schema: { type: 'string', pattern: KEYSET_FIELDS.next_after.pattern },
                description: 'Block-index cursor for the next page upward' },
          ] }],
    ['/{COIN}/api/checkpoint/{BLOCK_INDEX}/verify', 'Checkpoints', 'Check checkpoint signatures, anchoring status, canonical string, and validator set',
        'The checkpoint and validator set are read from the hub mirror. `quorum_verified` reports whether the served signatures meet quorum over the served set. `verified` is true only when both the checkpoint commitment and validator root are independently anchored; otherwise `verification_status` is `unanchored` or `unverified`. Keep using the returned checkpoint, canonical string, and validator set for explicit local verification, but never treat an unanchored answer as a trust root.'],
    // from/to are `required` because the handler 400s (INVALID_RANGE) without them, so a
    // client generated off the inherited page/limit/sortorder set could not call it.
    ['/{COIN}/api/checkpoints/range', 'Checkpoints', 'Quorum-signed checkpoints in a [from,to] block range (SPV forward-following)',
        null,
        { schema: { $ref: '#/components/schemas/CheckpointListResponse' },
          query: [
            { name: 'from', required: true, schema: { type: 'integer', minimum: 0 },
              description: 'First block height of the range, inclusive' },
            { name: 'to',   required: true, schema: { type: 'integer', minimum: 0 },
              description: 'Last block height of the range, inclusive; must be >= from. The span is capped server-side at 500 rows' },
          ] }],
    ['/{COIN}/api/hub-mirror/status', 'Checkpoints', 'Self-synced hub-mirror status: bootstrap state and watermark lag ({enabled:false} in externally-maintained mode)'],
    ['/{COIN}/api/proof/balance/{ADDRESS}/{TICK}', 'Proofs', 'SPV balance inclusion proof for an address/tick against the committed balances_root (height optional)'],
    // Present in the generated openapi.json but never in this table, so it survived only
    // as a hand-edit the next regeneration would drop: the same hazard as above, second instance.
    ['/{COIN}/api/proof/locked-balance/{ADDRESS}/{TICK}', 'Proofs', 'SPV locked-balance (XCHAIN_ESC) inclusion proof for an address/tick against the committed balances_root; 409 below the escrow leaf armed height (height optional)'],
    ['/{COIN}/api/proof/action/{ACTION_INDEX}', 'Proofs', 'SPV inclusion proof for an action against the committed state tree'],
    ['/{COIN}/api/proof/validator-set', 'Proofs', 'SPV proof of the BTC validator set at a snapshot height (stakes_root; BTC-only)'],
    ['/{COIN}/api/proof/contract-state/{CONTRACT_INDEX}/{KEY}', 'Proofs', 'SPV contract-state inclusion/non-inclusion proof for a contract key against the committed contract_state_root; 409 below the slot\'s armed height (height optional)'],
    // Registered with app.post() ONLY (src/XChainExplorer.js:653) -- no GET exists on
    // this path, so {noGet} skips the table conventions' default GET operation rather
    // than fabricating one. This was the gate's blind spot the M1.8 repair closes: the
    // old app.get(-only extractor never saw a POST registration at all.
    ['/{COIN}/api/contract/{CONTRACT_INDEX}/call', 'Contracts',
        'Read-only contract method simulation (the platform\'s eth_call): runs a method in a '
        + 'sandboxed xchain-vm against current state and discards all effects; nothing is ever '
        + 'committed on-chain. Default-off (EXPLORER_VM_QUERY_ENABLED) and rate-limited, because '
        + 'every call burns real CPU in a VM subprocess.',
        null,
        {
            noGet: true,
            schema: { $ref: '#/components/schemas/ContractCallResponse' },
            // 404/400/503 are already in the shared default set and all three are genuinely
            // emitted here (unknown coin / bad contract index / contract not found; malformed
            // method or params; VM disabled, drifted, unavailable, or the coin's replica stale).
            // Only the codes NOT in that default set are added.
            responses: {
                413: { description: 'Contract state exceeds the simulation size limit',
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
                429: { description: 'Too many concurrent simulations (globally or from this client); retry shortly',
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
            },
            post: {
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    method: { type: 'string', maxLength: 64, description: 'Contract method name (wire limit: 64 bytes; no | or ; delimiter characters)' },
                                    params: { type: 'array', items: { type: 'string' }, maxItems: 32, description: 'Method parameters as strings (wire limit: at most 32 entries of at most 1024 bytes each; no | delimiter)' },
                                    caller: { type: 'string', maxLength: 128, description: 'Simulated caller address. Defaults to a synthetic non-address marker (eth_call-from-zero semantics), so a permissioned branch sees "not the admin" unless a real caller is supplied' },
                                },
                                required: ['method'],
                            },
                        },
                    },
                },
            },
        }],
    // Batch reads: one POST for up to 20 addresses answering the same bodies the
    // per-address GETs return, keyed by address. A wallet polling several
    // addresses per chain sends one request per chain instead of two per address;
    // both share one rate limit (EXPLORER_BATCH_RATE_LIMIT_RPM).
    ['/{COIN}/api/balances', 'Core',
        'Token balances and address summary for up to 20 addresses in one request',
        null,
        {
            noGet: true,
            schema: {
                type: 'object',
                description: 'One entry per requested address, keyed by the address string',
                additionalProperties: {
                    type: 'object',
                    properties: {
                        balances: { description: 'The GET /balances/{address} body, or null when that read failed', nullable: true },
                        address:  { description: 'The GET /address/{address} body, or null when that read failed', nullable: true },
                        error:    { description: 'null, or { code, error, status } from the failed per-address read', nullable: true },
                    },
                },
            },
            responses: {
                429: { description: 'Too many batch requests from this client; retry after the window',
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
            },
            post: {
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    addresses: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 20, description: 'Addresses to read (duplicates collapsed, order kept); more than 20 answers 400 TOO_MANY_ADDRESSES' },
                                },
                                required: ['addresses'],
                            },
                        },
                    },
                },
            },
        }],
    ['/{COIN}/api/coinpay_obligations', 'Markets',
        'Open COINPAY obligations for up to 20 addresses in one request',
        null,
        {
            noGet: true,
            schema: {
                type: 'object',
                description: 'One entry per requested address, keyed by the address string',
                additionalProperties: {
                    type: 'object',
                    properties: {
                        coinpay_obligations: { description: 'The GET /coinpay_obligations/{address}/address body, or null when that read failed', nullable: true },
                        error: { description: 'null, or { code, error, status } from the failed per-address read', nullable: true },
                    },
                },
            },
            responses: {
                429: { description: 'Too many batch requests from this client; retry after the window',
                    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
            },
            post: {
                operationId: 'post_coinpay_obligations',
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    addresses: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 20, description: 'Addresses to read (duplicates collapsed, order kept); more than 20 answers 400 TOO_MANY_ADDRESSES' },
                                },
                                required: ['addresses'],
                            },
                        },
                    },
                },
            },
        }],
    ...WALLET_RANGE_ROUTES,
];

const QUERY_DESC = {
    block: 'block height', address: 'an XChain address', source: 'source address',
    destination: 'destination address', token: 'a token tick',
    contract: 'contract action index (on /search: a word from a contract name or description)',
    oracle: "a dispenser's ORACLE_ADDRESS (PRICE v1 publisher)",
    execution: 'execution action index', action_index: 'action index', match: 'cross-chain match id',
    pair: 'COIN/FIAT pair (e.g. BTC/USD)', round: 'oracle round id', status: 'lifecycle status',
    chain: 'target chain (e.g. BTC, LTC, DOGE)', network: 'target network (mainnet, testnet, regtest)',
    subtoken: 'parent tick (returns its sub-tokens)', recent: 'recent rows',
    tx_hash: 'transaction hash', tx_index: 'transaction index',
    call_id: 'cross-chain call id (64-hex)',
    poll: 'poll id (the creating action_index)', tick: 'a token tick',
    delegator: 'the delegating holder\'s XChain address', delegate: 'the recipient XChain address',
    provider: 'attestation provider id (e.g. http_get)',
    anchor: 'the mined DOGE anchor transaction id (doge_anchor_txid)',
    validator: 'validator id (peer)', key: 'consensus state key name',
    coin: 'coin symbol (e.g. BTC, LTC, DOGE)', module: 'service module name',
    event: 'telemetry event (install, update, start, heartbeat)',
    install: 'anonymous install UUID', country: 'ISO-3166 country code',
    search: 'free-text search term, minimum 3 characters (shorter terms return zero totals rather than erroring)',
    roster: 'project tick (returns that project\'s token roster)',
    name: 'FILE discovery name (by-name lookup); on /contracts: a word from a contract name or description',
    gate: 'the token ticker required to unlock a gated FILE',
    broadcast: 'a BROADCAST message or memo (substring match)',
    transaction: 'a transaction hash (substring match)',
};

function opId(p) {
    return p.replace('/{COIN}/api/', '').replace(/[{}]/g, '').replace(/[\/]+/g, '_').toLowerCase() || 'root';
}
function pathParams(p, types) {
    const params = [{ $ref: '#/components/parameters/coin' }];
    if (p.includes('{QUERY}')) {
        const kinds = Array.isArray(types) ? types : [types];
        params.push({
            name: 'QUERY', in: 'path', required: true, schema: { type: 'string' },
            description: 'The value to look up (interpreted per {TYPE}): ' +
                kinds.filter(Boolean).map((t) => `${t} = ${QUERY_DESC[t] || t}`).join('; '),
        });
    }
    // Enumerate {TYPE} only where the route table lists its types; a single-type route
    // accepts any trailing segment and does not narrow its answer by it.
    if (p.includes('{TYPE}'))
        params.push(Array.isArray(types) ? {
            name: 'TYPE', in: 'path', required: true,
            schema: { type: 'string', enum: types },
            description: 'How to interpret {QUERY}',
        } : {
            name: 'TYPE', in: 'path', required: true,
            schema: { type: 'string' },
            description: 'Any value is accepted; this route does not filter its result by it',
        });
    for (const extra of ['TICK1', 'TICK2', 'TICK', 'ADDRESS', 'ACTION_INDEX', 'BLOCK_INDEX', 'CONTRACT_INDEX', 'KEY',
        'NETWORK', 'ROW_ROOT', 'LEAF_INDEX'])
        if (p.includes(`{${extra}}`))
            params.push({ name: extra, in: 'path', required: true, schema: { type: 'string' } });
    return params;
}
const LIST_METHODS_SINGLE = new Set(['getAction', 'getAddress', 'getBlock', 'getToken', 'getProject',
    'getAddressCounts', 'getTokenCounts',
    'getContract', 'getContractState', 'getContractBalance', 'getExecution', 'getPublicKey',
    'getStatus', 'getNetwork', 'getMarket', 'getOrderbook', 'getTransaction', 'getTxState', 'getPending', 'getSearch', 'getXcall', 'getPoll',
    'getGovernanceStats',
    // BET single-object reads: getBetFeed resolves one market (terms + pools +
    // timeline) and getOracleStats one aggregate record, so neither paginates.
    'getBetFeed', 'getOracleStats',
    // One attestation lifecycle, one anchor and one checkpoint, each read whole.
    'getAttestation', 'getAnchor', 'getCheckpoint']);

// `opts` (SPECIAL entries only) describes a route the table conventions cannot:
// {query: [...]} its own query parameters instead of page/limit/sortorder,
// {description} operation-level prose that does not fit the one-line summary,
// {schema} a 200 body that is neither ListResponse nor ObjectResponse,
// {responses} extra status codes (a null value DELETES a default one, for
// routes that cannot emit it), and {response200} an entire 200 entry, for a
// body that is not JSON at all (binary routes). Without this every
// SPECIAL route inherited the paginated-list contract, which is wrong for the
// indexer proxies: they take an `action`, return one object, and never 503.
function operation([p, method, types, tag, summary], opts) {
    const o = opts || {};
    const isList = !o.query && !o.schema && !o.response200 && !LIST_METHODS_SINGLE.has(method);
    const params = pathParams(p, types);
    if (isList) params.push(
        { $ref: '#/components/parameters/page' },
        { $ref: '#/components/parameters/' + (listLimitMax(method) > 100 ? 'limitLarge' : 'limit') },
        { $ref: '#/components/parameters/sortorder' });
    if (method === 'getSends') params.push({ $ref: '#/components/parameters/legs' });
    if (method === 'getDispensers' && isList) params.push({ $ref: '#/components/parameters/open' });
    if (method === 'getDispensers' && isList && !types) params.push(...PAID_AT_PARAMETERS);
    if (isList && KEYSET_METHODS.has(method)) params.push(
        { $ref: '#/components/parameters/before' },
        { $ref: '#/components/parameters/after' });
    for (const q of o.query || []) params.push(Object.assign({ in: 'query' }, q));
    const responses = {
        200: o.response200 || {
            description: 'OK',
            content: {
                'application/json': {
                    schema: o.schema
                        || responseSchema(method, KEYSET_METHODS.has(method) ? KEYSET_FIELDS : null)
                        || { $ref: isList ? '#/components/schemas/ListResponse' : '#/components/schemas/ObjectResponse' },
                },
            },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        404: { $ref: '#/components/responses/NotFound' },
        503: { $ref: '#/components/responses/CoinUnavailable' },
    };
    for (const [code, body] of Object.entries(o.responses || {})) {
        if (body === null) delete responses[code];
        else responses[code] = body;
    }
    const item = {};
    // Routes are GET by default. {noGet} marks one registered with app.post() only
    // (the contract-call simulation route): fabricating a GET here would document a
    // method the server never handles on this path.
    if (!o.noGet)
        item.get = {
            operationId: opId(p), tags: [tag], summary,
            parameters: params,
            responses,
        };
    // {post} a second operation on the same path (routes registered with both verbs),
    // or, with {noGet}, the ONLY operation. It INHERITS this route's path parameters
    // and default status codes -- falling back to the same operationId/summary a GET
    // would have used when {post} does not override them -- so GET and POST on one
    // path can never document different failure sets, then adds its own requestBody
    // plus any codes only the POST can emit (a body limit, its own rate limit). The
    // table conventions describe GET-only routes, so this is opt-in per entry.
    if (o.post) {
        const post = Object.assign({ operationId: opId(p), tags: [tag], summary }, o.post);
        post.parameters = pathParams(p, types);
        post.responses = Object.assign({}, responses, o.post.responses || {});
        item.post = post;
    }
    // Attached to whichever operation exists, same as the SPECIAL description
    // handling below: a {noGet} route has only `post`.
    if (o.description) (item.get || item.post).description = o.description;
    return item;
}

const paths = {};
// A ROUTES entry may carry the same optional 6th `opts` element a SPECIAL entry
// passes, for a route whose 200 body the table conventions cannot describe.
for (const r of ROUTES) paths[r[0]] = operation(r, r[5]);
for (const [p, tag, summary, description, opts] of SPECIAL) {
    const specialPath = operation([p, 'special_' + opId(p), null, tag, summary], opts);
    const tablePath = paths[p];
    paths[p] = Object.assign({}, tablePath, specialPath);
    // Optional 4th element: prose that does not fit a one-line summary. Added
    // for oraclefeequote, whose entry had been hand-written into the generated
    // file WITH a description the generator could not express, so regenerating
    // silently dropped it. Attached to whichever operation exists: a {noGet} entry
    // (contract-call) has only `post`, everything else here still only has `get`.
    if (description) (paths[p].get || paths[p].post).description = description;
    // A path can combine a route-table GET with a directly registered POST.
    paths[p]['x-registered'] = tablePath ? 'table+express' : 'express';
}

const spec = {
    openapi: '3.1.0',
    info: {
        title: 'XChain Explorer API',
        version: '1.0.0',
        description: 'Read-only REST API for the XChain Platform: tokens, balances, actions, '
            + 'markets, smart contracts, staking, attestations, and state checkpoints on '
            + 'Bitcoin, Litecoin, and Dogecoin.\n\n'
            + 'Conventions: `coin` is the host chain, `tick` is a token symbol (there is no '
            + '"asset" field). Amounts are arbitrary-precision decimal strings, and so are chain '
            + 'indices (`block_index`, `action_index`, `checkpoint_seq`, `snapshot_block`) on both '
            + 'the REST and WebSocket surfaces: they compare byte-for-byte across endpoints and stay '
            + 'exact above 2^53. List responses '
            + 'are `{total, data: [...]}` with `page`/`limit`/`sortorder` query parameters '
            + '(limit defaults to and is clamped at 100; 500 on balances/holders). A malformed paging '
            + 'parameter answers 400 rather than a default. Lists that document `before`/`after` also '
            + 'page by cursor: `before` reads the page just below a cursor and `after` the page just '
            + 'above it, shown in `sortorder`; pass the response\'s `next_before` or `next_after` to '
            + 'continue the same walk at the same cost at any depth, where a deep `page` slows with depth. Errors are '
            + '`{error: "message", code: "STABLE_CODE"}`. See the error-code registry at '
            + 'https://docs.xchain.io/protocol/error-codes.md. A WebSocket API lives at '
            + '/{COIN}/api/websocket. Its transaction-state frames are MEMPOOL_ACTION, '
            + 'MEMPOOL_REMOVED, TX_CONFIRMED, and TX_INDEXED. See '
            + 'https://docs.xchain.io/components/explorer/websocket.md.\n\n'
            + 'LLM-friendly docs: https://docs.xchain.io/llms.txt',
        license: { name: 'AGPL-3.0-or-later', url: 'https://docs.xchain.io/legal/licensing.md' },
    },
    // Relative first: the docs page ships with every explorer, so "Try it out" must
    // call the instance that served it, not mainnet.
    servers: [
        { url: '/', description: 'This explorer instance' },
        { url: 'https://explorer.xchain.io', description: 'Public mainnet explorer' },
    ],
    tags: [
        { name: 'Core' }, { name: 'Tokens' }, { name: 'Action history' }, { name: 'Markets' },
        { name: 'Dispensers' }, { name: 'Contracts' }, { name: 'Staking' }, { name: 'Prices' },
        { name: 'Attestations' }, { name: 'Cross-chain' }, { name: 'Files' }, { name: 'Fees' },
        { name: 'Checkpoints' }, { name: 'Governance' }, { name: 'Network' },
    ],
    paths,
    components: {
        parameters: {
            coin: {
                name: 'COIN', in: 'path', required: true,
                schema: { type: 'string', enum: COINS },
                description: 'Chain + network: BTC/LTC/DOGE mainnet; T prefix = testnet, R prefix = regtest',
            },
            page: { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 }, description: 'Page number, 1 or more. A page whose first row lies past row 100000 answers 400 PAGE_TOO_DEEP; page deeper by `before`/`after` where the list offers them. A value that is not a whole number of at least 1 answers 400 INVALID_PAGE' },
            limit: { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 100 },
                description: 'Rows per page; a larger value is clamped to 100. A value that is not a whole number of at least 1 answers 400 INVALID_LIMIT' },
            limitLarge: { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 500, default: 500 },
                description: 'Rows per page; a larger value is clamped to 500. A value that is not a whole number of at least 1 answers 400 INVALID_LIMIT' },
            sortorder: { name: 'sortorder', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'] },
                description: 'Sort order, case-insensitive; descending by default (ascending on balances). Any other value answers 400 INVALID_SORTORDER' },
            legs: { name: 'legs', in: 'query', schema: { type: 'string', enum: ['all'] },
                description: 'Return every matching leg of each SEND action. Omit to cap each action at its first 10 legs; each row reports the uncapped legs_total' },
            open: { name: 'open', in: 'query', schema: { type: 'string', enum: ['0', '1'] },
                description: 'With {TYPE} address or ?address=, 1 returns only dispensers that still take payments (open or cancelling), in the rows and in the total. Any other value or {TYPE} answers 400 INVALID_OPEN' },
            before: {
                name: 'before', in: 'query', schema: { type: 'string', pattern: KEYSET_FIELDS.next_before.pattern },
                description: 'Keyset paging: the page of rows whose cursor lies just below this value, '
                    + 'shown in `sortorder`. A cursor is an integer for scalar lists and a JSON array for composite lists. '
                    + 'Pass the response\'s `next_before` to read the next page down at index cost whatever its '
                    + 'depth; `page` is ignored. Not combinable with `after`; an invalid scalar or array answers 400.',
            },
            after: {
                name: 'after', in: 'query', schema: { type: 'string', pattern: KEYSET_FIELDS.next_after.pattern },
                description: 'Keyset paging: the page of rows whose cursor lies just above this value, '
                    + 'shown in `sortorder`. Pass the response\'s `next_after` to read the next page up; '
                    + 'every continuation stays above this bound. `page` is ignored. Not combinable with '
                    + '`before`; a non-numeric value answers 400.',
            },
        },
        schemas: {
            ListResponse: {
                type: 'object',
                properties: {
                    total: { type: 'integer', description: 'Total matching rows' },
                    data: { type: 'array', items: { type: 'object' }, description: 'Result rows (fields vary per endpoint; amounts are decimal strings)' },
                    runtime: { type: 'string', description: 'Amount of time to execute and return the data' },
                    ...KEYSET_FIELDS,
                },
                required: ['total', 'data'],
            },
            ObjectResponse: { type: 'object', description: 'Single result object (fields vary per endpoint; amounts are decimal strings)' },
            // Typed because a downstream alert depends on it. The shape is
            // db.getNetwork()'s object plus the `runtime` every JSON response carries;
            // test/unit/http/network_response_contract.test.js drives the real producer
            // against this schema, so a field rename fails there rather than in the
            // dashboard. Chain values here are plain integers, not the decimal-string
            // chain indices the info.description describes.
            NetworkAsset: {
                type: 'object',
                description: 'A coin or token identity with its quoted prices (decimal strings).',
                properties: {
                    name:   { type: 'string' },
                    symbol: { type: 'string' },
                    price: {
                        type: 'object',
                        properties: {
                            btc: { type: 'string', description: 'Price in BTC, 8dp decimal string' },
                            usd: { type: 'string', description: 'Price in USD, decimal string. Absent for a coin with no current price; "0.00" for XCHAIN' },
                        },
                        required: ['btc'],
                    },
                },
                required: ['name', 'symbol', 'price'],
            },
            NetworkResponse: {
                type: 'object',
                description: 'Network statistics for one coin: indexer tip, mempool depth, per-action-type record counts, fee tiers, coin/XCHAIN identity and prices, and recommended finality depths.',
                properties: {
                    network: {
                        type: 'object',
                        description: 'This coin\'s indexer tip. `block` is the height the dashboard checkpoint-stall alert reads.',
                        properties: {
                            block:       { type: 'integer', description: 'Indexer tip height' },
                            time:        { type: 'integer', description: 'Unix time of the tip block (0 when the chain is empty)' },
                            unconfirmed: { type: ['integer', 'null'], description: 'Unconfirmed XChain-carrying transactions (decoder API or DB); null means the mempool read is unavailable' },
                            // The coin node's whole mempool, not just our share of it. Null rather
                            // than 0 on a deployment with no decoder API, because "we cannot see it"
                            // and "there is nothing there" are different answers for a reader.
                            unconfirmed_node: { type: ['integer', 'null'], description: 'The coin node\'s TOTAL mempool tx count (XChain or not), from the decoder API; null when no decoder API endpoint is configured/reachable' },
                        },
                        required: ['block', 'time', 'unconfirmed'],
                    },
                    totals: {
                        type: 'object',
                        additionalProperties: { type: 'integer' },
                        description: 'Exact record count per action table, keyed by table name',
                    },
                    fee: {
                        type: 'object',
                        description: 'Suggested fee tiers in sat/vByte from this coin\'s encoder',
                        properties: {
                            low:    { type: 'number' },
                            medium: { type: 'number' },
                            high:   { type: 'number' },
                        },
                        required: ['low', 'medium', 'high'],
                    },
                    coin:   { $ref: '#/components/schemas/NetworkAsset' },
                    xchain: { $ref: '#/components/schemas/NetworkAsset' },
                    finality: {
                        type: 'object',
                        additionalProperties: { type: 'integer' },
                        description: 'Recommended confirmation depth per chain (display guidance, never a gate)',
                    },
                    runtime: { type: 'string', description: 'Server-side render time, present on every JSON response' },
                },
                required: ['network', 'totals', 'fee', 'coin', 'xchain', 'finality'],
            },
            TokenStatsEntry: {
                type: 'object',
                description: 'A ranked token with its current supply and issuance location. Board-specific metrics are present on the boards that rank by them.',
                properties: {
                    rank:        { type: 'integer', minimum: 1 },
                    tick:        { type: 'string' },
                    supply:      { type: 'string', pattern: '^[0-9]+(\\.[0-9]+)?$' },
                    max_supply:  { type: 'string', pattern: '^[0-9]+(\\.[0-9]+)?$' },
                    decimals:    { type: 'integer', minimum: 0 },
                    block_index: { type: 'integer' },
                    block_time:  { type: ['integer', 'null'] },
                    holders:     { type: 'integer', minimum: 0 },
                    actions:     { type: 'integer', minimum: 0 },
                    daily:       { type: 'array', minItems: 7, maxItems: 7, items: { type: 'integer', minimum: 0 } },
                    dispenses:   { type: 'integer', minimum: 0 },
                },
                required: ['rank', 'tick', 'supply', 'max_supply', 'decimals', 'block_index', 'block_time'],
            },
            TokenStatsResponse: {
                type: 'object',
                description: 'Token count and leaderboards for one coin at one indexer tip.',
                properties: {
                    coin: { type: 'string' },
                    tip: {
                        type: 'object',
                        properties: {
                            block: { type: 'integer' },
                            time:  { type: 'integer' },
                        },
                        required: ['block', 'time'],
                    },
                    window: {
                        type: 'object',
                        properties: {
                            days:      { type: 'integer' },
                            from_time: { type: 'integer' },
                            to_time:   { type: 'integer' },
                        },
                        required: ['days', 'from_time', 'to_time'],
                    },
                    tokens_total: { type: ['integer', 'null'], description: 'Token count; null while the indexer is still counting' },
                    top_by_holders: {
                        type: ['array', 'null'], items: { $ref: '#/components/schemas/TokenStatsEntry' },
                        description: 'Top tokens by holder count; null while the indexer is still counting',
                    },
                    newest: { type: 'array', items: { $ref: '#/components/schemas/TokenStatsEntry' } },
                    top_by_activity: { type: 'array', items: { $ref: '#/components/schemas/TokenStatsEntry' } },
                    top_by_dispenses: {
                        type: ['array', 'null'], items: { $ref: '#/components/schemas/TokenStatsEntry' },
                        description: 'Top tokens by valid dispenses; null while the indexer is still counting',
                    },
                    top_by_supply: {
                        type: ['array', 'null'], items: { $ref: '#/components/schemas/TokenStatsEntry' },
                        description: 'Top tokens by current supply; null while the indexer is still counting',
                    },
                    runtime: { type: 'string', description: 'Server-side render time, present on every JSON response' },
                    counting: { type: 'array', items: { type: 'string' }, description: 'Counter families still being built; their sections are null' },
                },
                required: ['coin', 'tip', 'window', 'tokens_total', 'top_by_holders', 'newest', 'top_by_activity', 'top_by_dispenses', 'top_by_supply', 'counting'],
            },
            // Both checkpoint routes retain {checkpoints, count}. The paged
            // /checkpoints route also answers {data, total}; the range route does not.
            CheckpointListResponse: {
                type: 'object',
                properties: {
                    checkpoints: { type: 'array', items: { $ref: '#/components/schemas/Checkpoint' },
                        description: 'Quorum-signed state checkpoints; chain indices are decimal strings' },
                    count: { type: 'integer', description: 'Number of checkpoints returned' },
                    data: { type: 'array', items: { $ref: '#/components/schemas/Checkpoint' },
                        description: 'The current page of checkpoints (present on /checkpoints)' },
                    total: { type: 'integer', description: 'Total checkpoints across every page (present on /checkpoints)' },
                    mirror_bootstrapped: { type: 'boolean', description: 'Self-synced hub mirror has completed its initial bootstrap (present only on /checkpoints)' },
                    mirror_lag_seconds: { type: ['integer', 'null'], description: 'Age of the mirror watermark (present only on /checkpoints)' },
                },
                required: ['checkpoints', 'count'],
            },
            // getSearch always runs all five category COUNT queries (so `totals` is
            // complete on every call, typed or not) but only populates `data` when TYPE
            // names the matched category; the untyped /search/{QUERY} form therefore
            // always answers with an empty `data` and real `totals`.
            //
            // `contracts` is the one category that is not a substring match: contract
            // names and descriptions are matched through the contracts table's FULLTEXT
            // index, so its count is word-based where the other four are LIKE.
            SearchResponse: {
                type: 'object',
                properties: {
                    data: { type: 'array', items: { type: 'object' },
                        description: 'Matching rows for TYPE (empty on the untyped /search/{QUERY} form, which returns totals only)' },
                    totals: {
                        type: 'object',
                        description: 'Match count per category, independent of which TYPE (if any) was requested',
                        properties: {
                            addresses:    { type: 'integer' },
                            broadcasts:   { type: 'integer' },
                            contracts:    { type: 'integer', description: 'Contracts whose declared name or description matches (FULLTEXT, word-based)' },
                            tokens:       { type: 'integer' },
                            transactions: { type: 'integer' },
                        },
                        required: ['addresses', 'broadcasts', 'contracts', 'tokens', 'transactions'],
                    },
                },
                required: ['data', 'totals'],
            },
            // src/contract/vm_query.js simulate()'s result, reshaped by processContractCallRequest.
            // `simulation` is spread out from the raw VM result with an explicit
            // disclaimer key so no client can mistake a would-be effect for a
            // committed one: the route reads MUTABLE contract state but writes nothing.
            ContractCallResponse: {
                type: 'object',
                description: 'Result of a read-only contract method simulation. Nothing here was committed on-chain.',
                properties: {
                    success:     { type: 'boolean', description: 'Whether the simulated method completed without an on-chain-equivalent revert' },
                    error:       { type: ['string', 'null'], description: 'Revert/error message when success is false; null otherwise' },
                    gasUsed:     { type: 'integer', description: 'Gas consumed under the display-only gas schedule (informational; never fee-charged)' },
                    returnValue: { description: 'The method\'s return value; shape depends on the contract' },
                    returnOversize: { type: 'boolean', description: 'True when an activated VM suppressed a serialized return over 65,536 UTF-16 units' },
                    logs:        { type: 'array', items: { type: 'object' }, description: 'Log/event entries the simulated call emitted' },
                    simulation: {
                        type: 'object',
                        description: 'Disclosed would-be effects; nothing here was committed on-chain.',
                        properties: {
                            note:           { type: 'string', description: 'Fixed disclaimer: "read-only preview; nothing was committed on-chain"' },
                            stateChanges:   { type: 'object', description: 'Contract state keys the call would have written' },
                            stateDeletes:   { type: 'array', items: { type: 'string' }, description: 'Contract state keys the call would have deleted' },
                            emittedActions: { type: 'array', items: { type: 'object' }, description: 'Cross-chain/emission actions the call would have queued' },
                        },
                        required: ['note'],
                    },
                },
                required: ['success', 'simulation'],
            },
            // Mirrors xchain-indexer Actions.computePreflight(); `valid` is
            // nullable because "no verdict" is a distinct answer from "invalid".
            PreflightResponse: {
                type: 'object',
                properties: {
                    action: { type: 'string', description: 'The action as classified, after alias resolution' },
                    coin: { type: 'string', description: 'Host chain the verdict was computed on' },
                    supported: { type: 'boolean', description: 'Whether the action handler actually ran (independent of native-fee support)' },
                    valid: { type: ['boolean', 'null'], description: 'Would the action be accepted at the current tip; null when no verdict was produced' },
                    status: { type: 'string', description: 'Verdict status from the dry-run ("valid", or the rejecting status)' },
                    error: { type: ['string', 'null'], description: 'Why the action would be rejected; null when valid' },
                    guardInert: { type: 'boolean', description: 'The controller guard was not entered, so the verdict is inconclusive' },
                    denied: { type: 'boolean', description: 'Action is not offered on this public surface (VM actions)' },
                    feeExempt: { type: 'boolean', description: 'Settlement/lifecycle action with no dry-runnable verdict' },
                    busy: { type: 'boolean', description: 'Dry-run admission window full; retry shortly' },
                    retryable: { type: 'boolean', description: 'Set alongside busy' },
                    cached: { type: 'boolean', description: 'Served from the block-height-keyed verdict memo' },
                    note: { type: 'string', description: 'Explanatory text accompanying a no-verdict response' },
                    // Echoed from the same dry-run that produced the verdict, so a
                    // confirm screen can disclose the protocol fee without a second call to
                    // /feequote. XCHAIN-denominated (the fee row is, in every payment mode);
                    // sizing a native-coin output is still /feequote's job.
                    xchainFee: { type: ['string', 'null'], description: 'Protocol fee the action would owe, XCHAIN-denominated decimal string (8dp); null when the run staged no fee record, absent on no-verdict responses' },
                    // Which way the fee was settled in the dry-run, and what the payer
                    // holds to settle it with: without these a caller cannot tell an XCHAIN-mode
                    // refusal apart from a structural one, or see it coming at all.
                    feeMode: { type: 'string', enum: ['xchain', 'native'], description: 'Fee settlement mode the verdict was computed under' },
                    feeModeNeeded: { type: 'boolean', description: 'The caller named neither feeMode nor feeOutputs, and XCHAIN would be taken from its balance; ask again with one of them' },
                    xchainFeeStartHeight: { type: 'integer', description: 'Set shortly before the height from which XCHAIN pays the fee on this chain: that height' },
                    feeTick: { type: 'string', description: 'Ticker the protocol fee is denominated in (the gas token)' },
                    feeTokenBalance: { type: ['string', 'null'], description: 'Payer balance of feeTick at the quoted height, decimal string (8dp); null when it could not be read' },
                    feeAffordable: { type: ['boolean', 'null'], description: 'Whether feeTokenBalance covers xchainFee; null in native mode (the fee is not paid from that balance) or when either input is unknown' },
                    // Deliberately typed as they are actually emitted. This proxy passes the
                    // indexer's dry-run values straight through as JSON numbers, so it is the
                    // one endpoint that departs from the decimal-string convention for chain
                    // indices stated above. Documented rather than quietly re-typed, because
                    // clients already parse the shipped shape.
                    blockIndex: { type: 'integer', description: 'Tip height the verdict was computed against (a JSON number here, not a decimal string)' },
                    blockTime: { type: 'integer', description: 'Unix timestamp of that block, used for the dry-run' },
                    // BATCH only, and the reason a batch pre-flight is worth doing at all:
                    // sub-commands are NOT atomic, so the batch-level `valid` says nothing
                    // about which of them will settle. Undocumented until now, which left the
                    // one field a batch composer actually reads out of the published contract.
                    subCommands: {
                        type: 'array',
                        description: 'BATCH only: each sub-command\'s own verdict, in list order. Sub-commands are not atomic, so the batch-level `valid` does not tell a composer which of them will settle.',
                        items: {
                            type: 'object',
                            properties: {
                                position: { type: 'integer', description: 'Position in the batch, 0-based' },
                                action: { type: 'string', description: 'Sub-command action name, after alias resolution' },
                                status: { type: ['string', 'null'], description: 'This sub-command\'s own verdict status ("valid", or the rejecting status); null when the handler recorded none' },
                                refused: { type: ['string', 'null'], description: 'Set instead of a status when the sub-command was never dispatched (a VM-reaching action is not run on this public surface); null otherwise' },
                                legs: {
                                    type: 'array',
                                    description: 'Multi-leg SEND only: each leg and its own settlement status, in wire order.',
                                    items: {
                                        type: 'object',
                                        properties: {
                                            tick: { type: ['string', 'null'] },
                                            amount: { type: ['string', 'null'] },
                                            destination: { type: ['string', 'null'] },
                                            status: { type: ['string', 'null'] },
                                        },
                                    },
                                },
                            },
                            required: ['position', 'action'],
                        },
                    },
                    // Disclosed, not judged: a probe carries no transaction and therefore no
                    // oracle fee outputs, so the indexer reports what is owed per oracle rather
                    // than faking a verdict it cannot compute.
                    oracleFeesOwed: {
                        type: 'object',
                        description: 'BATCH only: total oracle usage fee owed per oracle address, summed over the batch\'s Mode B DISPENSER sub-commands. Disclosed so a composer can size the outputs; not part of the verdict.',
                        additionalProperties: { type: 'string' },
                    },
                },
                required: ['action', 'supported'],
            },
            Error: {
                type: 'object',
                properties: {
                    error: { type: 'string', description: 'Human-readable message' },
                    code: { type: 'string', description: 'Stable machine-readable code (see https://docs.xchain.io/protocol/error-codes.md)' },
                },
                required: ['error'],
            },
        },
        responses: {
            BadRequest: { description: 'Bad request', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
            NotFound: { description: 'Not found', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
            CoinUnavailable: { description: 'Coin not configured on this explorer', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
    },
};

// Refuse a typed body that would silently replace a hand-written one above.
for (const name of Object.keys(COMPONENT_SCHEMAS))
    if (spec.components.schemas[name]) throw new Error(`openapi.build: schema ${name} is declared twice`);
Object.assign(spec.components.schemas, COMPONENT_SCHEMAS);
for(const fragment of STATS_FRAGMENTS){
    for(const name of Object.keys(fragment.SCHEMAS))
        if(spec.components.schemas[name]) throw new Error(`openapi.build: schema ${name} is declared twice`);
    Object.assign(spec.components.schemas, fragment.SCHEMAS);
}

const out = path.join(__dirname, 'openapi.json');
fs.writeFileSync(out, JSON.stringify(spec, null, 2) + '\n');
console.log(`wrote ${out}: ${Object.keys(paths).length} paths (${ROUTES.length} table routes + ${SPECIAL.length} special)`);
