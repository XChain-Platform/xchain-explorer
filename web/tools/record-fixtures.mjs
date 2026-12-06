/*********************************************************************
 *
 * Copyright (c) 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { NETWORK_COINS } from '../src/api/networks.js';
import { primaryAction } from '../src/pages/tx/summary.js';
import { typedSearchReads } from '../src/shell/searchPlan.js';
import { metadataUrl } from '../src/tis/metadataUrl.js';
import { checkFixtures, recordFixtures } from './fixtureStore.mjs';

const ADDRESS = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
const TRANSACTION = '988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9';
const SEARCH_QUERY = 'XCHAIN';
const METADATA_TOKEN = Object.freeze({ coin: 'TDOGE', tick: 'VELVETDUCK' });
const PLAIN_TOKEN = Object.freeze({ coin: 'TBTC', tick: 'XCHAIN' });
const TESTNET_COINS = NETWORK_COINS.testnet;
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(SCRIPT_DIR, '..');
const ROOT_DIR = path.resolve(WEB_DIR, '..');
const FIXTURE_DIR = path.join(WEB_DIR, 'test', 'fixtures', 'testnet');
const ENDPOINTS = JSON.parse(fs.readFileSync(
    path.join(WEB_DIR, 'src', 'api', 'endpoints.json'),
    'utf8',
));
const TEMPLATES = Object.freeze({ ...ENDPOINTS, ...ENDPOINTS.exceptions });

const TOKEN_COUNTS = Object.freeze([
    'tokenHistory',
    'tokenHolders',
    'tokenMints',
    'tokenSends',
    'tokenIssues',
]);
const ADDRESS_COUNTS = Object.freeze([
    'addressHistory',
    'addressDebits',
    'addressCredits',
    'addressFees',
    'addressExecutions',
    'addressSends',
    'addressEscrows',
]);
function requestPath(name, params = {}, query) {
    const template = TEMPLATES[name];
    if (typeof template !== 'string') throw new RangeError(`Unknown endpoint: ${name}`);
    const pathname = template.replace(/\{([^{}]+)\}/g, (_, parameter) => {
        if (params[parameter] === undefined) {
            throw new RangeError(`Missing parameter: ${parameter}`);
        }
        return parameter === 'COIN'
            ? String(params[parameter])
            : encodeURIComponent(String(params[parameter]));
    });
    const search = new URLSearchParams(query);

    return search.size > 0 ? `${pathname}?${search}` : pathname;
}
function homePlan() {
    const paths = TESTNET_COINS.flatMap((coin) => {
        const params = { COIN: coin };
        return [
            requestPath('network', params),
            requestPath('blocks', params, { limit: 8 }),
            requestPath('actions', params, { limit: 1 }),
            requestPath('sends', params, { limit: 8 }),
            requestPath('mints', params, { limit: 8 }),
            requestPath('issues', params, { limit: 8 }),
        ];
    });

    paths.push(requestPath('token', { COIN: 'TBTC', QUERY: 'XCHAIN' }));
    return paths;
}
function tokenPlan({ coin, tick }) {
    const params = { COIN: coin, QUERY: tick, TICK: tick };
    return [
        requestPath('token', params),
        requestPath('network', params),
        requestPath('tokenMarkets', params),
        ...TOKEN_COUNTS.map((name) => requestPath(name, params, { limit: 1 })),
    ];
}
function addressPlan() {
    const params = { COIN: 'TBTC', QUERY: ADDRESS };
    return [
        requestPath('address', params),
        requestPath('network', params),
        requestPath('addressBalances', params, { limit: 25 }),
        requestPath('addressBalances', params, { limit: 500 }),
        ...ADDRESS_COUNTS.map((name) => requestPath(name, params, { limit: 1 })),
    ];
}
function transactionPlan() {
    const params = { COIN: 'TBTC', HASH: TRANSACTION };
    return [
        requestPath('transaction', params),
        requestPath('network', params),
    ];
}
function searchPlan() {
    return TESTNET_COINS.map((coin) => requestPath('search', {
        COIN: coin,
        QUERY: SEARCH_QUERY,
    }));
}
function missPlan() {
    return [
        requestPath('address', { COIN: 'TDOGE', QUERY: ADDRESS }),
        requestPath('transaction', { COIN: 'TDOGE', HASH: TRANSACTION }),
        requestPath('token', { COIN: 'TBTC', QUERY: 'VELVETDUCK' }),
    ];
}
function unique(paths) {
    return [...new Set(paths)];
}

function seedPlan() {
    return unique([
        ...homePlan(),
        ...searchPlan(),
        ...tokenPlan(METADATA_TOKEN),
        ...tokenPlan(PLAIN_TOKEN),
        ...addressPlan(),
        ...transactionPlan(),
        requestPath('network', { COIN: 'BTC' }),
        ...missPlan(),
    ]);
}

function readManifest(dir) {
    try {
        const parsed = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
        return Array.isArray(parsed.files) ? parsed.files : [];
    } catch {
        return [];
    }
}

function fixtureReader(dir) {
    const entries = new Map(readManifest(dir).map((entry) => [entry.url, entry]));
    return (url) => {
        const entry = entries.get(url);
        if (!entry) return null;
        try {
            return JSON.parse(fs.readFileSync(path.join(dir, entry.file), 'utf8'));
        } catch {
            return null;
        }
    };
}

function typedSearchPlan(readFixture) {
    const results = TESTNET_COINS.map((coin) => {
        const url = requestPath('search', { COIN: coin, QUERY: SEARCH_QUERY });
        const fixture = readFixture(url);
        return { coin, ok: fixture?.status === 200, data: fixture?.body };
    });

    return typedSearchReads(results).map(({ coin, type }) => requestPath(
        'typedSearch',
        { COIN: coin, QUERY: SEARCH_QUERY, TYPE: type },
        { limit: 25 },
    ));
}

function metadataPlan(readFixture) {
    const tokenUrl = requestPath('token', {
        COIN: METADATA_TOKEN.coin,
        QUERY: METADATA_TOKEN.tick,
    });
    const description = readFixture(tokenUrl)?.body?.info?.description;
    const url = metadataUrl(description);

    return url ? [requestPath('relay', {}, {
        url,
        coin: METADATA_TOKEN.coin,
        tick: METADATA_TOKEN.tick,
    })] : [];
}

function actionPlan(readFixture) {
    const txUrl = requestPath('transaction', { COIN: 'TBTC', HASH: TRANSACTION });
    const action = primaryAction(readFixture(txUrl)?.body?.actions);

    return action ? [requestPath('action', {
        COIN: 'TBTC',
        INDEX: action.action_index,
    })] : [];
}

function derivedPlan(readFixture) {
    return unique([
        ...typedSearchPlan(readFixture),
        ...metadataPlan(readFixture),
        ...actionPlan(readFixture),
    ]);
}

function completePlan(dir) {
    const seed = seedPlan();
    const readFixture = fixtureReader(dir);
    return unique([...seed, ...derivedPlan(readFixture)]);
}
function expectedContent(readFixture) {
    const errors = [];
    const check = (url, predicate, message) => {
        if (!predicate(readFixture(url))) errors.push(message);
    };
    const [addressMiss, txMiss, tokenMiss] = missPlan();
    const mainnet = requestPath('network', { COIN: 'BTC' });
    const plainToken = requestPath('token', {
        COIN: PLAIN_TOKEN.coin,
        QUERY: PLAIN_TOKEN.tick,
    });

    check(addressMiss, (item) => item?.status === 400
        && item.body?.code === 'INVALID_ADDRESS', 'address miss is not 400 INVALID_ADDRESS');
    check(txMiss, (item) => item?.status === 200
        && Array.isArray(item.body?.actions) && item.body.actions.length === 0,
    'transaction miss does not contain an empty actions array');
    check(tokenMiss, (item) => item?.status === 404, 'token miss is not 404');
    check(mainnet, (item) => item?.status === 200
        && Number(item.body?.coin?.price?.usd) > 0, 'Mainnet price is not non-zero');
    check(plainToken, (item) => item?.status === 200
        && metadataUrl(item.body?.info?.description) === null,
    'XCHAIN on TBTC unexpectedly has a metadata URL');
    return errors;
}

function fixtureShapeErrors(dir, paths) {
    const errors = [];
    const readFixture = fixtureReader(dir);
    const missUrls = new Set(missPlan());

    for (const url of paths) {
        const item = readFixture(url);
        if (!item || item.url !== url || !Number.isInteger(item.status)
            || !Object.hasOwn(item, 'body') || Number.isNaN(Date.parse(item.fetchedAt))) {
            errors.push(`invalid fixture shape for ${url}`);
        } else if (!missUrls.has(url) && item.status !== 200) {
            errors.push(`expected status 200 for ${url}, received ${item.status}`);
        }
    }
    return [...errors, ...expectedContent(readFixture)];
}

function manifestErrors(dir) {
    const entries = readManifest(dir);
    const errors = [];
    const urls = new Set();
    const files = new Set(entries.map((entry) => entry.file));

    for (const entry of entries) {
        if (urls.has(entry.url)) errors.push(`duplicate manifest URL ${entry.url}`);
        urls.add(entry.url);
    }
    try {
        for (const file of fs.readdirSync(dir)) {
            if (file !== 'manifest.json' && !files.has(file)) {
                errors.push(`fixture file is not in the manifest: ${file}`);
            }
        }
    } catch {
        errors.push('fixture directory is missing');
    }
    return errors;
}

function checkRecordedFixtures() {
    const paths = completePlan(FIXTURE_DIR);
    const result = checkFixtures({ paths, dir: FIXTURE_DIR });
    const errors = [
        ...fixtureShapeErrors(FIXTURE_DIR, paths),
        ...manifestErrors(FIXTURE_DIR),
    ];
    const metadataCount = metadataPlan(fixtureReader(FIXTURE_DIR)).length;
    const actionCount = actionPlan(fixtureReader(FIXTURE_DIR)).length;

    if (metadataCount !== 1) errors.push('VELVETDUCK metadata read is missing from the plan');
    if (actionCount !== 1) errors.push('transaction primary action read is missing from the plan');
    for (const url of result.missing) errors.push(`missing fixture for ${url}`);
    if (errors.length > 0) {
        for (const error of errors) console.error(error);
        return false;
    }
    console.log(`Fixture check passed: ${paths.length} plan URLs.`);
    if (result.unlisted.length > 0) {
        console.log(`Unlisted fixtures: ${result.unlisted.join(', ')}`);
    }
    return true;
}

function sleep(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
async function recordStage(base, paths, dir) {
    return recordFixtures({
        base,
        paths,
        dir,
        fetch: (...args) => globalThis.fetch(...args),
        sleep,
        now: () => new Date(),
    });
}

async function publishStages(stages) {
    const files = stages.flatMap((stage) => readManifest(stage));

    await fs.promises.rm(FIXTURE_DIR, { recursive: true, force: true });
    await fs.promises.mkdir(FIXTURE_DIR, { recursive: true });
    for (const entry of files) {
        const stage = stages.find((candidate) => fs.existsSync(path.join(candidate, entry.file)));
        await fs.promises.copyFile(
            path.join(stage, entry.file),
            path.join(FIXTURE_DIR, entry.file),
        );
    }
    files.sort((left, right) => left.url.localeCompare(right.url));
    await fs.promises.writeFile(
        path.join(FIXTURE_DIR, 'manifest.json'),
        JSON.stringify({ files }, null, 2),
    );
}

async function configuredBase() {
    const config = JSON.parse(await fs.promises.readFile(
        path.join(WEB_DIR, 'public', 'config.json'),
        'utf8',
    ));
    return config.legacyBase;
}

async function record() {
    const temporaryRoot = await fs.promises.mkdtemp(path.join(
        ROOT_DIR,
        'tmp',
        'record-fixtures-',
    ));
    const seedDir = path.join(temporaryRoot, 'seed');
    const derivedDir = path.join(temporaryRoot, 'derived');

    try {
        const base = await configuredBase();
        const seed = seedPlan();
        await recordStage(base, seed, seedDir);
        const derived = derivedPlan(fixtureReader(seedDir));
        if (metadataPlan(fixtureReader(seedDir)).length !== 1) {
            throw new Error('VELVETDUCK did not provide one metadata URL');
        }
        if (actionPlan(fixtureReader(seedDir)).length !== 1) {
            throw new Error('transaction did not provide one primary action');
        }
        await recordStage(base, derived, derivedDir);
        await publishStages([seedDir, derivedDir]);
    } finally {
        await fs.promises.rm(temporaryRoot, { recursive: true, force: true });
    }
}

async function main() {
    const args = process.argv.slice(2);
    if (args.length === 1 && args[0] === '--check') {
        if (!checkRecordedFixtures()) process.exitCode = 1;
        return;
    }
    if (args.length !== 0) {
        console.error('Usage: node web/tools/record-fixtures.mjs [--check]');
        process.exitCode = 2;
        return;
    }

    await fs.promises.mkdir(path.join(ROOT_DIR, 'tmp'), { recursive: true });
    await record();
    if (!checkRecordedFixtures()) process.exitCode = 1;
}

main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
});
