// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useCallback, useEffect, useRef, useState } from 'react';

import { dispenserRows, sameAddress } from './dispenser.js';
import { readServing } from './offerReads.js';
import { startRead } from './startRead.js';
import { readAddressDispensers } from './useAddressDispensers.js';

const CLOCK_MS = 30000;
export const REFRESH_MS = 60000;
// The least time between two checks when a visitor comes back to the page.
const RETURN_MS = 15000;
const OLD_MS = 180000;
// How long a visitor who came back waits before the page calls its last check old.
const WAIT_MS = 30000;
const NOTHING = Object.freeze({ key: null, parts: [null, null, null], settled: false });

// Counts the waiting rows, without those the address sent itself. Rows beyond the
// answer count, as nobody knows who sent them.
async function readPending(client, coin, address, signal) {
    const body = await client.read('addressMempool', { COIN: coin, QUERY: address }, { signal });
    const total = Number(body?.total ?? NaN);
    if (!Number.isFinite(total)) throw new Error('Unreadable list of waiting payments');
    const own = dispenserRows(body).filter(({ source }) => sameAddress(source, address)).length;
    return Math.max(0, total - own);
}

// Reads the dollar rate and the age of the newest block from one cached answer.
async function readChain(client, coin, signal) {
    const body = await client.readNetwork(coin, { signal });
    const blockTime = Number(body?.network?.time ?? NaN);
    if (!(blockTime > 0)) throw new Error('Unreadable age of the newest block');
    return { dollars: body.coin?.price?.usd ?? null, blockTime };
}

// Draws again while a page stays open and when it is seen again, so an offer ends and a
// warning starts on time.
function useClock() {
    const [, setTick] = useState(0);
    useEffect(() => {
        const draw = () => setTick((tick) => tick + 1);
        const timer = setInterval(draw, CLOCK_MS);
        document.addEventListener('visibilitychange', draw);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', draw);
        };
    }, []);
}

// Puts a new answer in the place of the older one. A failed read keeps the last answer and its age.
function withAnswer(parts, place, answer, at) {
    return answer ? parts.map((part, index) => (index === place ? { ...answer, at } : part)) : parts;
}

/**
 * Runs the three reads a payment depends on: the open dispensers of the address, the
 * payments waiting there, and the chain's rate and age. With a `currency` only the dispensers
 * that take it are read, the oldest first. Without an `address` nothing runs.
 *
 * They run again every minute and when the page is seen again, never while it is hidden. A new
 * round ends what is left of the one before. Every answer counts the moment it is there, so
 * `body` can already close a sale while the other reads still run. Nothing may be offered while
 * `loading` or `failed` is true: before the first answers, and once one of the three is older
 * than three minutes, which `stale` tells apart. `returning` marks the wait of a visitor who
 * comes back after that. `rounds` counts the rounds that ended. `retry` forgets the answers and
 * runs all three again.
 */
export function usePaymentChecks(client, coin, address, currency = null) {
    const [attempt, setAttempt] = useState(0);
    const [answer, setAnswer] = useState(NOTHING);
    const [returnedAt, setReturnedAt] = useState(null);
    const [rounds, setRounds] = useState(0);
    const wanted = useRef(currency);
    wanted.current = currency;
    const key = JSON.stringify([coin, address, currency?.key ?? null, attempt]);
    const retry = useCallback(() => setAttempt((value) => value + 1), []);
    useClock();

    useEffect(() => {
        if (!address) return undefined;
        let timer = null;
        let startedAt = 0;
        let round = [];
        const reads = [
            (signal) => (wanted.current
                ? readServing(client, coin, address, wanted.current, signal)
                : readAddressDispensers(client, coin, address, signal)),
            (signal) => readPending(client, coin, address, signal),
            (signal) => readChain(client, coin, signal),
        ];

        function endRound() {
            round.forEach((cancel) => cancel());
            round = [];
        }

        function plan() {
            clearTimeout(timer);
            if (!document.hidden) timer = setTimeout(check, Math.max(0, startedAt + REFRESH_MS - Date.now()));
        }

        function check() {
            const at = Date.now();
            startedAt = at;
            plan();
            endRound();
            let waiting = reads.length;
            round = reads.map((read, place) => startRead(read, (answer) => {
                waiting -= 1;
                const done = waiting === 0;
                if (done) {
                    setReturnedAt(null);
                    setRounds((count) => count + 1);
                }
                setAnswer((last) => {
                    const { parts, settled } = last.key === key ? last : NOTHING;
                    return { key, parts: withAnswer(parts, place, answer, at), settled: settled || done };
                });
            }));
        }

        function look() {
            plan();
            if (document.hidden || Date.now() - startedAt < RETURN_MS) return;
            setReturnedAt(Date.now());
            check();
        }

        setReturnedAt(null);
        check();
        document.addEventListener('visibilitychange', look);
        return () => {
            endRound();
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', look);
        };
    }, [address, client, coin, key]);

    // An answer for another address or an earlier attempt counts as none.
    const { parts, settled } = answer.key === key ? answer : NOTHING;
    const [list, pending, chain] = parts;
    const complete = parts.every(Boolean);
    const oldest = complete ? Math.min(...parts.map(({ at }) => at)) : null;
    const old = complete && Date.now() - oldest >= OLD_MS;
    const returning = old && returnedAt !== null && Date.now() - returnedAt < WAIT_MS;
    const loading = returning || (!complete && !settled);
    return {
        loading,
        returning,
        failed: !loading && (old || !complete),
        stale: old && !returning,
        attempt,
        rounds,
        body: list?.value ?? null,
        pending: pending?.value ?? null,
        dollars: chain?.value.dollars ?? null,
        blockTime: chain?.value.blockTime ?? null,
        loadedAt: oldest === null ? null : oldest / 1000,
        retry,
    };
}
