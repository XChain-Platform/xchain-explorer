// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { BlocksStatBand } from './BlocksStatBand.jsx';
import { LatestBlocks } from './LatestBlocks.jsx';
import { loadBlocksLanding } from './blocksLandingData.js';

const STILL_COUNTING = 'Still counting';

function statsData(data) {
    if (data === null) return null;
    return {
        ...data,
        chains: data.chains.map((chain) => ({
            ...chain,
            avgSeconds: chain.statsFailed
                || chain.avgSeconds === null
                || chain.counting?.includes('avg_block_seconds')
                ? STILL_COUNTING
                : chain.avgSeconds,
        })),
    };
}

function BlocksLandingBody({ data, coins }) {
    return (
        <div style={{ display: 'grid', gap: 'var(--xc-space-4)' }}>
            <BlocksStatBand data={statsData(data)} coins={coins} />
            <LatestBlocks data={data} coins={coins} />
        </div>
    );
}

function listSub({ coins, data }) {
    const everyChain = coins.length > 1 ? ', every chain' : '';
    const complete = data !== null
        && !data.chains.some(({ blocksFailed }) => blocksFailed)
        && typeof data.total === 'number';
    if (!complete) return `Newest first${everyChain}`;
    return `${data.total.toLocaleString('en-US')} blocks, newest first${everyChain}`;
}

export const blocksLanding = {
    load: ({ client, coins }) => loadBlocksLanding({
        coins,
        readBlocks: (one) => client.read('blocks', { COIN: one }, { query: { limit: 7 } }),
        readStats: (one) => client.read('blockStats', { COIN: one }),
        readStatus: (one) => client.read('status', { COIN: one }),
    }),
    Body: BlocksLandingBody,
    listTitle: 'All blocks',
    listSub,
};
