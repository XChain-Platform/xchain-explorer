// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    Anchor,
    BadgeCheck,
    ChartNoAxesCombined,
    DollarSign,
    Timer,
} from 'lucide-react';

import {
    addressCell,
    amountCell,
    blockCell,
    numberCell,
    textCell,
    timeCell,
    tokenCell,
} from '../../lists/cells.jsx';
import { PricesBody } from '../../pages/prices/PricesLanding.jsx';
import { loadPriceLanding } from '../../pages/prices/priceLanding.js';

const columns = (...definitions) => Object.freeze(definitions.map(Object.freeze));

// An anchor refused for its version has payload fields read under the wrong layout.
const UNDECODED_ANCHOR_STATUS = 'invalid: VERSION (unknown)';

function anchorCell(cell) {
    return {
        ...cell,
        render(row, ...rest) {
            if (row.status !== UNDECODED_ANCHOR_STATUS) return cell.render(row, ...rest);
            if (cell.key === 'version') return 'v?';
            return cell.render({ ...row, [cell.key]: null }, ...rest);
        },
    };
}

export const configs = Object.freeze([
    Object.freeze({
        path: 'prices',
        endpoint: 'prices',
        icon: DollarSign,
        title: 'Prices',
        multiChain: true,
        landing: {
            load: loadPriceLanding,
            Body: PricesBody,
            listTitle: null,
        },
        columns: columns(
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Source', 'source'),
            numberCell('Type', 'version'),
            textCell('Coin', 'coin'),
            tokenCell('Token', 'tick'),
            textCell('Fiat', 'fiat'),
            numberCell('Rounds', 'round_number'),
            numberCell('Pairs', 'pair_count'),
            amountCell('Value', 'value'),
            amountCell('Fee', 'fee'),
        ),
    }),
    Object.freeze({
        path: 'oracle_prices',
        endpoint: 'oraclePrices',
        icon: ChartNoAxesCombined,
        title: 'Oracle Prices',
        columns: columns(
            timeCell('Time', 'block_time'),
            textCell('Chain', 'source_chain'),
            addressCell('Source', 'source_address'),
            tokenCell('Token', 'tick', undefined, 'PRICE'),
            textCell('Fiat', 'fiat'),
            amountCell('Value', 'value'),
        ),
    }),
    Object.freeze({
        path: 'price_snapshots',
        endpoint: 'priceSnapshots',
        icon: Timer,
        title: 'Price Rounds',
        columns: columns(
            timeCell('Time', 'block_timestamp'),
            numberCell('Ref Block', 'reference_block'),
            textCell('Ref Chain', 'reference_chain'),
            textCell('Pair', 'coin_pair'),
            amountCell('Price', 'price'),
            numberCell('Validators', 'validator_count'),
            numberCell('Round', 'consensus_round'),
            textCell('Status', 'status'),
        ),
    }),
    Object.freeze({
        path: 'attestations',
        endpoint: 'attestations',
        icon: BadgeCheck,
        title: 'Attestations',
        multiChain: true,
        columns: columns(
            blockCell('Block'),
            timeCell('Time'),
            addressCell('Source', 'source'),
            numberCell('Type', 'version'),
            textCell('Provider', 'provider_id'),
            textCell('Request ID', 'request_id'),
            textCell('Response', 'response_status'),
            textCell('Action Status', 'status'),
        ),
    }),
    Object.freeze({
        path: 'anchors',
        endpoint: 'anchors',
        icon: Anchor,
        title: 'Anchors',
        columns: columns(
            blockCell('Block'),
            timeCell('Time'),
            anchorCell(textCell('Chain', 'chain')),
            anchorCell(textCell('Network', 'network')),
            anchorCell(numberCell('Version', 'version')),
            anchorCell(numberCell('Checkpoint Seq', 'checkpoint_seq')),
            anchorCell(blockCell('Snapshot Block', 'snapshot_block')),
            anchorCell(numberCell('Matches', 'match_count')),
        ),
    }),
]);
