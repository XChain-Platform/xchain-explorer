// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { chainField } from '../../parts/chainField.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

import { apiClient } from '../../api/client.js';
import { tokenIconUrl } from '../../actions/TokenIcon.jsx';
import { multiplyDecimals } from '../../money/decimal.js';
import { amt, int } from '../../parts/format.js';
import styles from './dispenserHeader.module.css';

const DASH = '–';
const DEFAULT_TOKEN_ICON = apiClient.url('iconDefault', {});

function ratio(value, divisor) {
    const numerator = Number(value);
    const denominator = Number(divisor);
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
        return null;
    }
    return numerator / denominator;
}

function assetName(primary, secondary) {
    return primary ?? secondary ?? '';
}

function titleCase(value) {
    if (value === null || value === undefined || value === '') return DASH;
    const text = String(value);
    return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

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
            width="160"
            height="160"
            viewBox={`-2 -2 ${modules.size + 4} ${modules.size + 4}`}
            shapeRendering="crispEdges"
            role="img"
            aria-label="Payment address QR code"
        >
            <rect
                className={styles.qrBackground}
                x="-2"
                y="-2"
                width={modules.size + 4}
                height={modules.size + 4}
            />
            <path d={cells.join('')} />
        </svg>
    );
}

function TokenArt({ coin, tick }) {
    function useDefaultIcon(event) {
        if (event.currentTarget.getAttribute('src') !== DEFAULT_TOKEN_ICON) {
            event.currentTarget.src = DEFAULT_TOKEN_ICON;
        }
    }

    return (
        <img
            className={styles.tokenArt}
            src={tokenIconUrl(coin, tick) ?? DEFAULT_TOKEN_ICON}
            onError={useDefaultIcon}
            alt=""
            width="120"
            height="120"
        />
    );
}

function Price({ data }) {
    const asset = assetName(data.get_coin, data.get_tick);
    const coinPrice = `${amt(data.get_amount)} ${asset}`.trim();
    const hasFiat = data.fiat_amount !== null
        && data.fiat_amount !== undefined
        && data.fiat_code !== null
        && data.fiat_code !== undefined;

    return (
        <div className={styles.price}>
            <strong>{hasFiat ? `${amt(data.fiat_amount)} ${data.fiat_code}` : coinPrice}</strong>
            {hasFiat ? <span>{coinPrice}</span> : null}
        </div>
    );
}

export function DispenserHeader({ data, coin, client }) {
    const [counts, setCounts] = useState({ machines: null, pending: null });
    const state = data.state ?? {};
    const status = state.status ?? data.status;
    const giveTick = assetName(data.give_tick, data.give_coin);
    const getAsset = assetName(data.get_coin, data.get_tick);
    const left = ratio(state.give_remaining, data.give_amount);
    const loaded = ratio(data.give_escrow, data.give_amount);
    const sold = left === null || loaded === null ? null : Math.max(0, loaded - left);
    const earned = sold === null ? null : multiplyDecimals(String(sold), data.get_amount);
    const stockPercent = left === null || loaded === null || loaded <= 0
        ? 0
        : Math.min(100, Math.max(0, (left / loaded) * 100));
    const isOpen = String(status).toLowerCase() === 'open';
    const machineCount = counts.machines;
    const machineWord = Number(machineCount) === 1 ? 'machine' : 'machines';

    useEffect(() => {
        let current = true;
        const params = { COIN: coin, QUERY: data.get_address };
        Promise.all([
            client.read(
                'addressDispensers',
                params,
                { query: { limit: 1 } },
            ).then((body) => body?.total ?? null, () => null),
            client.read('addressMempool', params)
                .then((body) => body?.total ?? null, () => null),
        ]).then(([machines, pending]) => {
            if (current) setCounts({ machines, pending });
        });

        return () => {
            current = false;
        };
    }, [client, coin, data.get_address]);

    return (
        <div className={styles.wrapper}>
            <section
                className={styles.ticket}
                aria-label={`Dispenser machine ${data.action_index}`}
            >
                <div className={styles.offer}>
                    <SheetRows rows={[{ label: 'Blockchain', value: chainField(coin) }]} />
                    <div className={styles.offerHeading}>
                        <span className={styles.label}>What you get</span>
                        <span className={styles.machineStatus}>
                            <span
                                className={`${styles.status} ${isOpen ? styles.open : ''}`.trim()}
                            >
                                {titleCase(status)}
                            </span>
                            <span>Machine #{data.action_index}</span>
                        </span>
                    </div>

                    <div className={styles.identity}>
                        <TokenArt coin={coin} tick={data.give_tick} />
                        <div className={styles.identityText}>
                            <h1
                                className={styles.tokenTitle}
                                aria-label={`Dispenser #${data.action_index}`}
                            >
                                <a
                                    className={styles.tokenLink}
                                    href={
                                        `/${encodeURIComponent(coin)}/token/`
                                        + encodeURIComponent(data.give_tick)
                                    }
                                >
                                    {giveTick || DASH}
                                </a>
                            </h1>
                            <div className={styles.perVend}>
                                <span className={styles.srOnly}>
                                    {amt(data.give_amount)} {giveTick}
                                </span>
                                {amt(data.give_amount)} per vend
                                {' · sold by '}
                                <a
                                    href={
                                        `/${encodeURIComponent(coin)}/address/`
                                        + encodeURIComponent(data.source)
                                    }
                                >
                                    {data.source}
                                </a>
                            </div>
                        </div>
                    </div>

                    <div
                        className={styles.stockBar}
                        role="progressbar"
                        aria-label="Stock remaining"
                        aria-valuemin="0"
                        aria-valuemax={loaded ?? 0}
                        aria-valuenow={left ?? 0}
                    >
                        <span style={{ width: `${stockPercent}%` }} />
                    </div>
                    <div className={styles.stockCaption}>
                        <span>
                            {left === null ? DASH : amt(left)} of{' '}
                            {loaded === null ? DASH : amt(loaded)} left
                        </span>
                        <span>{sold === null ? DASH : amt(sold)} sold</span>
                    </div>

                    <div className={styles.chips}>
                        <span className={`${styles.chip} ${styles.leftChip}`}>
                            {left === null ? DASH : amt(left)} vends left
                        </span>
                        <span className={styles.chip}>
                            {counts.pending === null ? DASH : int(counts.pending)} pending
                        </span>
                        <span className={styles.chip}>{sold === null ? DASH : amt(sold)} sold</span>
                    </div>

                    <div className={styles.details}>
                        Machine #{data.action_index}
                        {' · opened block '}{int(data.block_index)}
                        {' · owner '}
                        <a
                            href={
                                `/${encodeURIComponent(coin)}/address/`
                                + encodeURIComponent(data.source)
                            }
                        >
                            {data.source}
                        </a>
                        {' · earned '}{earned === null ? DASH : amt(earned)} {getAsset}
                    </div>
                </div>

                <div className={styles.purchase}>
                    <span className={styles.label}>How to buy</span>
                    <QrCode value={data.get_address} />
                    <span className={styles.sendExactly}>Send exactly</span>
                    <Price data={data} />
                    <span className={styles.address}>{data.get_address}</span>
                </div>
            </section>

            <aside className={styles.note}>
                <span>
                    This address runs{' '}
                    {machineCount === null ? DASH : int(machineCount)} vending{' '}
                    {machineWord}.
                    {Number(machineCount) > 1 ? ' One payment can trigger more than one.' : ''}
                </span>
                <a
                    href={
                        `/${encodeURIComponent(coin)}/shop/`
                        + encodeURIComponent(data.get_address)
                    }
                >
                    See everything for sale at this address →
                </a>
            </aside>
        </div>
    );
}
