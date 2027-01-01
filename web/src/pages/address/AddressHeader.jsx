/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { Store } from 'lucide-react';
import QRCode from 'qrcode';

import { fiat } from '../../money/fiat.js';
import { Card } from '../../parts/Card.jsx';
import { chainField } from '../../parts/chainField.jsx';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { LinkButton } from '../../parts/LinkButton.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { ago, amt, int } from '../../parts/format.js';
import entityStyles from '../../parts/entityHeader.module.css';
import { baseOf } from '../../api/networks.js';
import { shopPath } from '../../dispenser/dispenser.js';
import { addressSheet } from './addressSheet.js';
import styles from './address.module.css';
import { usePreference } from '../../shell/preferences.js';
import { resolveRoundPrice } from '../prices/priceLanding.js';

function QrCode({ value }) {
    const modules = QRCode.create(String(value), { errorCorrectionLevel: 'M' }).modules;
    const cells = [];

    for (let y = 0; y < modules.size; y += 1) {
        for (let x = 0; x < modules.size; x += 1) {
            if (modules.get(x, y)) cells.push(`M${x} ${y}h1v1h-1z`);
        }
    }

    return (
        <svg
            className={styles.qr}
            width="120"
            height="120"
            viewBox={`-2 -2 ${modules.size + 4} ${modules.size + 4}`}
            shapeRendering="crispEdges"
            role="img"
            aria-label="Address QR code"
        >
            <rect className={styles.qrBackground} x="-2" y="-2" width={modules.size + 4} height={modules.size + 4} />
            <path d={cells.join('')} />
        </svg>
    );
}

function activityValue(activity, coin) {
    if (activity === null) return amt(null);
    return (
        <span className={styles.activity}>
            <a href={`/${coin}/block/${activity.block}`}>Block {int(activity.block)}</a>
            <small>{ago(activity.timestamp)}</small>
        </span>
    );
}

function coinValue(value, coin, network, priceRound, currency) {
    const price = resolveRoundPrice(priceRound, baseOf(coin), currency).price
        ?? (currency === 'USD' ? network?.coin?.price?.usd : null);
    const fiatText = fiat(value, price, currency, { holding: true });
    return (
        <span className={styles.coinAmount}>
            <span>{amt(value)} {baseOf(coin) ?? coin}</span>
            {fiatText ? <span className={styles.fiat}>{fiatText}</span> : null}
        </span>
    );
}

function rowValue(row, coin, network, priceRound, currency) {
    if (row.kind === 'chain') return chainField(coin, network?.coin?.name ?? baseOf(coin) ?? coin);
    if (row.kind === 'coin') return coinValue(row.value, coin, network, priceRound, currency);
    if (row.kind === 'int') return int(row.value);
    if (row.kind === 'activity') return activityValue(row.value, coin);
    return row.value ?? amt(null);
}

function renderedRows(rows, coin, network, priceRound, currency) {
    return rows.map((row) => ({
        key: row.label,
        label: row.label,
        value: rowValue(row, coin, network, priceRound, currency),
    }));
}

export function AddressHeader({
    coin, address, info, network, historyFirst = null, priceRound = null, sellsHere = false,
}) {
    const currency = usePreference('fiat');
    const sheet = addressSheet(info, historyFirst);
    const actions = sellsHere ? [
        <LinkButton key="dispensers" primary icon={Store} href={shopPath(coin, address)}>
            Dispensers at this address
        </LinkButton>,
    ] : [];

    return (
        <Card className={entityStyles.card}>
            <div className={entityStyles.shell}>
                <div className={entityStyles.art}><QrCode value={address} /></div>
                <div className={entityStyles.main}>
                    <HeaderLine
                        title={address}
                        sub="Address"
                        actions={actions}
                        className={`${entityStyles.identity} ${sellsHere ? entityStyles.identityWithAction : ''}`.trim()}
                    />
                    <div className={entityStyles.sheet}>
                        <SheetRows rows={renderedRows(sheet.left, coin, network, priceRound, currency)} />
                        <SheetRows rows={renderedRows(sheet.right, coin, network, priceRound, currency)} />
                    </div>
                </div>
            </div>
        </Card>
    );
}
