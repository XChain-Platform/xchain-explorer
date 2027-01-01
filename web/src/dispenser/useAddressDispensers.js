// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useState } from 'react';

import { dispenserRows, dispensersAt, missesSome } from './dispenser.js';

// The most rows the server returns at once.
export const ROW_LIMIT = 100;

// Reads the open dispensers that pay out at an address or belong to it, oldest first as
// the chain serves them, in one request.
export function readAddressDispensers(client, coin, address, signal) {
    return client.read(
        'addressDispensers',
        { COIN: coin, QUERY: address },
        { query: { open: 1, sortorder: 'asc', limit: ROW_LIMIT }, ...(signal ? { signal } : {}) },
    ).then((body) => {
        if (!Array.isArray(body?.data) || !(Number(body.total ?? NaN) >= body.data.length)) {
            throw new Error('Unreadable list of dispensers');
        }
        return body;
    });
}

// Says whether the address has something to show about payments, false until the one read answers.
export function useSellsHere(client, coin, address) {
    const [sellsHere, setSellsHere] = useState(false);

    useEffect(() => {
        let current = true;
        setSellsHere(false);
        Promise.resolve().then(() => readAddressDispensers(client, coin, address)).then(
            (body) => {
                if (!current) return;
                const { here, heldHere } = dispensersAt(dispenserRows(body), coin, address);
                setSellsHere(here.length > 0 || heldHere.length > 0 || missesSome(body));
            },
            () => {},
        );
        return () => { current = false; };
    }, [address, client, coin]);

    return sellsHere;
}
