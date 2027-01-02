// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import * as Lucide from 'lucide-react';
import { ChainStatTile } from '../../parts/landing/ChainStatTile.jsx';
import { PageLink } from '../../links/FieldLink.jsx';
import { ago, int } from '../../parts/format.js';
import { formatAverage } from './blocksLandingData.js';
import styles from './blocksStatBand.module.css';

function linesOf(data, valueOf) {
    return (data?.chains ?? []).map((chain) => ({
        coin: chain.coin,
        ...valueOf(chain),
    }));
}

function BlocksStatBand({ data, coins }) {
    const loading = data === null;
    const tipLines = linesOf(data, (chain) => ({
        value: (
            <PageLink kind="block" value={chain.tip?.block} coin={chain.coin}>{int(chain.tip?.block)}</PageLink>
        ),
        note: chain.tip === null ? null : ago(chain.tip.time),
    }));
    const indexedLines = linesOf(data, (chain) => ({ value: int(chain.total) }));
    const syncLines = linesOf(data, (chain) => ({
        value: chain.sync.short,
        tone: chain.sync.tone,
    }));
    const averageLines = linesOf(data, (chain) => ({
        value: formatAverage(chain.avgSeconds),
    }));

    return (
        <section className={styles.band} aria-label="Block statistics">
            <ChainStatTile
                icon={Lucide.Box}
                label="Chain tip"
                lines={tipLines}
                window="right now"
                loading={loading}
            />
            <ChainStatTile
                icon={Lucide.Blocks}
                label="Blocks indexed"
                value={!loading && coins.length > 1 ? int(data.total) : null}
                lines={indexedLines}
                window="all time"
                loading={loading}
            />
            <ChainStatTile
                icon={Lucide.RefreshCw}
                label="Sync"
                lines={syncLines}
                window="right now"
                loading={loading}
            />
            <ChainStatTile
                icon={Lucide.Timer}
                label="Average block time"
                lines={averageLines}
                window="last 100 blocks"
                loading={loading}
            />
        </section>
    );
}

export { BlocksStatBand };
