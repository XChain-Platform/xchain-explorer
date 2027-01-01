// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useCallback, useEffect, useRef, useState } from 'react';

import { readAccepted, readListPage } from './offerReads.js';
import { startRead } from './startRead.js';
import { REFRESH_MS } from './usePaymentChecks.js';

// How long the visitor can pause between two letters before the search runs.
export const TYPING_MS = 300;
// A round of payment reads that ends this long after the last look brings a new one.
const NEXT_LOOK_MS = 45000;
// After this long the list says that it is old instead of showing prices.
const OLD_LIST_MS = 180000;
const NO_ANSWER = Object.freeze({ key: null, value: null, at: 0, failed: null });

export const FIRST_LOOK = Object.freeze({ accepts: null, sells: '', order: 'oldest', page: 1 });

function lookKey({ accepts, sells, order, page }) {
    return JSON.stringify([accepts?.key ?? null, sells.trim().toUpperCase(), order, page]);
}

/**
 * Reads what an address sells: what its dispensers take, and one page of them to look through.
 *
 * What they take is read when the page opens, the first page of them with the first `lookAgain`,
 * and later both together. `lookAgain` is called after a round of payment reads, so the two kinds
 * of rounds do not run at the same time. It waits out a minute unless the payment reads have shown
 * that the last answer no longer holds.
 * Another `look` reads only its page, after a moment while the visitor types, and ends the read
 * before it: an older answer never replaces a newer one. A failed read keeps the last answer and
 * its age.
 */
export function useAddressOffers(client, coin, address, look) {
    const [attempt, setAttempt] = useState(0);
    const [accepted, setAccepted] = useState({ value: null, failed: false });
    const [list, setList] = useState(NO_ANSWER);
    const key = lookKey(look);
    const latest = useRef(look);
    const startedAt = useRef(0);
    const listed = useRef(false);
    const asked = useRef({ key, sells: look.sells });
    const running = useRef({ accepted: () => {}, list: () => {} });
    latest.current = look;
    const retry = useCallback(() => setAttempt((value) => value + 1), []);

    const readList = useCallback(() => {
        const wanted = latest.current;
        const wantedKey = lookKey(wanted);
        const at = Date.now();
        listed.current = true;
        running.current.list();
        setList((last) => (last.failed === null ? last : { ...last, failed: null }));
        running.current.list = startRead(
            (signal) => readListPage(client, coin, address, { ...wanted, sells: wanted.sells.trim() }, signal),
            (answer) => setList((last) => (answer
                ? { key: wantedKey, value: answer.value, at, failed: null }
                : { ...last, failed: wantedKey })),
        );
    }, [address, client, coin]);

    const readTaken = useCallback(() => {
        startedAt.current = Date.now();
        running.current.accepted();
        running.current.accepted = startRead(
            (signal) => readAccepted(client, coin, address, signal),
            (answer) => setAccepted((last) => (answer
                ? { value: answer.value, failed: false }
                : { ...last, failed: true })),
        );
    }, [address, client, coin]);

    useEffect(() => {
        setAccepted((last) => (last.failed ? { ...last, failed: false } : last));
        listed.current = false;
        readTaken();
        const { current } = running;
        return () => {
            current.accepted();
            current.list();
        };
    }, [attempt, readTaken]);

    const lookAgain = useCallback((now) => {
        if (document.hidden) return;
        const due = now || Date.now() - startedAt.current >= NEXT_LOOK_MS;
        if (due) readTaken();
        if (due || !listed.current) readList();
    }, [readList, readTaken]);

    // Without a first answer no payment reads run, so nothing else would ask again.
    const unanswered = accepted.failed && accepted.value === null;
    useEffect(() => {
        if (!unanswered) return undefined;
        let timer = null;
        function plan() {
            timer = setTimeout(() => {
                if (!document.hidden) readTaken();
                plan();
            }, Math.max(1000, startedAt.current + REFRESH_MS - Date.now()));
        }
        plan();
        return () => clearTimeout(timer);
    }, [readTaken, unanswered]);

    useEffect(() => {
        if (asked.current.key === key) return undefined;
        const pause = asked.current.sells === look.sells ? 0 : TYPING_MS;
        asked.current = { key, sells: look.sells };
        running.current.list();
        const timer = setTimeout(readList, pause);
        return () => clearTimeout(timer);
    }, [key, look.sells, readList]);

    const old = list.value !== null && Date.now() - list.at >= OLD_LIST_MS;
    const failed = list.failed === key && (list.key !== key || old);
    return {
        accepted: accepted.value,
        loading: accepted.value === null && !accepted.failed,
        list: {
            rows: list.value?.rows ?? null,
            total: list.value?.total ?? null,
            loading: !failed && (list.key !== key || old),
            failed,
        },
        lookAgain,
        readList,
        retry,
    };
}
