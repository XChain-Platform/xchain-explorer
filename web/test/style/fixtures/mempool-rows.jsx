// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createRoot } from 'react-dom/client';
import '@xchain-wallet/core/ui/tokens.css';
import '../../../src/explorerType.css';
import { ComposedPage, composedConfig } from '../../../src/templates/composed.js';

// Fills the mempool with the longest values a row can carry.
const token = 'A'.repeat(250);
const to = '1H5hdXyoR8pz76WTH3zxUZs3KkoJ7Aznsy';
const source = '1AirdropPLR7UaYMtMNN6tRhiVL39tdRrD';
const legs = Array.from({ length: 8050 }, () => `954771.72172476|${to}`).join('|');
const rows = [
    `SEND|0|${token}|21000000.123456789012345678|${to}`,
    'SEND|0|XCHAIN|92233720368.54775807|bc1qx8tfd8jzad7gfpppy44zedavek88pkjynsznz5',
    `SEND|1|XCHAIN|${legs}`,
    `BATCH|0|ISSUE|0|LONGONE|1000;SEND|0|XCHAIN|1|${to};SEND|0|XCHAIN|2|${to}`,
    `ISSUE|0|${token}|1000`,
    `SEND|0|XCHAIN|1|${to}`,
].map((data, index) => ({
    tx_hash: String(index).repeat(64), source, data, action: data.split('|')[0], first_seen: 1795834344,
}));
const client = {
    read: async (name) => (name === 'mempool'
        ? { data: rows, total: rows.length }
        : { data: [], total: 0 }),
};

createRoot(document.getElementById('root')).render(
    <ComposedPage client={client} coin="TBTC" pageConfig={composedConfig('mempool')} />,
);
