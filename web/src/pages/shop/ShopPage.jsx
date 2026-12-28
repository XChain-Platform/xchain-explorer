// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { chainField } from '../../parts/chainField.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';

import { tokenIconUrl } from '../../actions/TokenIcon.jsx';
import { apiClient } from '../../api/client.js';
import { baseOf } from '../../api/networks.js';
import { planPayment } from './planPayment.js';
import styles from './shop.module.css';

const DEFAULT_TOKEN_ICON = apiClient.url('iconDefault', {});
const COIN_DECIMALS = 8;

function machineStatus(machine) {
    return String(
        machine?.state?.status ?? machine?.current_status ?? machine?.status ?? '',
    ).toLowerCase();
}

function activeMachine(machine) {
    const status = machineStatus(machine);
    return status === 'open' || status === 'cancelling';
}

function paymentCode(machine) {
    return machine?.get_tick || machine?.get_coin || '';
}

function hasFiatPrice(machine) {
    return machine?.fiat_amount !== null
        && machine?.fiat_amount !== undefined
        && machine?.fiat_amount !== '';
}

function currenciesFor(machines, coin) {
    const currencies = new Map();
    const nativeCoin = baseOf(coin) ?? coin;

    for (const machine of machines) {
        const code = paymentCode(machine);
        if (!code || currencies.has(code)) continue;
        const requestedDecimals = Number(machine.get_decimals);
        const hasDecimals = machine.get_decimals !== null
            && machine.get_decimals !== undefined
            && machine.get_decimals !== '';
        currencies.set(code, {
            code,
            decimals: hasDecimals && Number.isInteger(requestedDecimals) && requestedDecimals >= 0
                ? requestedDecimals
                : COIN_DECIMALS,
        });
    }

    return [...currencies.values()].sort((left, right) => {
        if (left.code === coin || left.code === nativeCoin) return -1;
        if (right.code === coin || right.code === nativeCoin) return 1;
        return left.code.localeCompare(right.code);
    });
}

function decimalParts(value) {
    const match = String(value).match(/^(\d+)(?:\.(\d*))?$/);
    if (!match) return null;
    const fraction = match[2] ?? '';
    return { integer: BigInt(`${match[1]}${fraction}`), scale: fraction.length };
}

function decimalLessThan(left, right) {
    const leftParts = decimalParts(left);
    const rightParts = decimalParts(right);
    if (!leftParts || !rightParts) return String(left).localeCompare(String(right)) < 0;
    const scale = Math.max(leftParts.scale, rightParts.scale);
    const leftInteger = leftParts.integer * (10n ** BigInt(scale - leftParts.scale));
    const rightInteger = rightParts.integer * (10n ** BigInt(scale - rightParts.scale));
    return leftInteger < rightInteger;
}

function cheapestPrice(machines, code) {
    let cheapest = null;
    for (const machine of machines) {
        if (paymentCode(machine) !== code) continue;
        const price = String(machine.get_amount ?? '');
        if (price && (cheapest === null || decimalLessThan(price, cheapest))) cheapest = price;
    }
    return cheapest ?? '';
}

function machineRows(body) {
    const rows = Array.isArray(body) ? body : body?.data;
    if (!Array.isArray(rows)) return [];
    return rows.map((machine) => {
        if (machine?.state) return machine;
        return {
            ...machine,
            state: {
                status: machine?.current_status ?? machine?.status,
                give_remaining: machine?.escrow_remaining ?? machine?.give_escrow,
            },
        };
    });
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
            width="120"
            height="120"
            viewBox={`-2 -2 ${modules.size + 4} ${modules.size + 4}`}
            shapeRendering="crispEdges"
            role="img"
            aria-label="Address QR code"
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

function TokenArt({ coin, tick, className = '' }) {
    function useDefaultIcon(event) {
        if (event.currentTarget.getAttribute('src') !== DEFAULT_TOKEN_ICON) {
            event.currentTarget.src = DEFAULT_TOKEN_ICON;
        }
    }

    return (
        <img
            className={className}
            src={tokenIconUrl(coin, tick) ?? DEFAULT_TOKEN_ICON}
            onError={useDefaultIcon}
            alt=""
            width="56"
            height="56"
            loading="lazy"
            decoding="async"
        />
    );
}

function Header({ coin, address, count }) {
    const noun = count === 1 ? 'machine' : 'machines';
    return (
        <section className={styles.headerCard} aria-labelledby="shop-address">
            <QrCode value={address} />
            <div className={styles.headerCopy}>
                <span className={styles.eyebrow}>VENDING MACHINES AT THIS ADDRESS</span>
                <h1 id="shop-address">{address}</h1>
                <SheetRows rows={[{ label: 'Blockchain', value: chainField(coin) }]} />
                <p>
                    {count} {noun} open · send {coin} to this address to buy · one payment is spent
                    {' '}machine by machine, oldest first
                </p>
            </div>
            <a className={styles.addressLink} href={`/${coin}/address/${encodeURIComponent(address)}`}>
                Address details →
            </a>
        </section>
    );
}

function Calculator({ amount, currencies, payWith, plan, onAmount, onPayWith }) {
    return (
        <section className={styles.calculator} aria-label="Payment calculator">
            <label className={styles.calculatorLabel} htmlFor="shop-amount">IF YOU SEND</label>
            <div className={styles.paymentInput}>
                <input
                    id="shop-amount"
                    aria-label="Amount to send"
                    inputMode="decimal"
                    value={amount}
                    onChange={(event) => onAmount(event.target.value)}
                />
                <select
                    aria-label="Pay with"
                    value={payWith.code}
                    onChange={(event) => onPayWith(event.target.value)}
                >
                    {currencies.map((currency) => (
                        <option value={currency.code} key={currency.code}>{currency.code}</option>
                    ))}
                </select>
            </div>
            <span className={styles.calculatorLabel}>YOU GET</span>
            <div className={styles.chips} aria-live="polite">
                {plan.lines.length > 0
                    ? plan.lines.map((line) => (
                        <span className={styles.resultChip} key={line.id}>
                            {line.gets} {line.tick}
                        </span>
                    ))
                    : <span className={styles.noResult}>No machines trigger</span>}
            </div>
        </section>
    );
}

function stock(machine) {
    const give = decimalParts(machine.give_amount);
    const remaining = decimalParts(machine.state?.give_remaining ?? machine.give_escrow);
    const loaded = decimalParts(machine.give_escrow);

    function vends(value) {
        if (!give || !value || give.integer === 0n) return 0n;
        return (value.integer * (10n ** BigInt(give.scale)))
            / (give.integer * (10n ** BigInt(value.scale)));
    }

    const left = vends(remaining);
    const total = loaded ? vends(loaded) : left;
    const percent = total > 0n
        ? Number((left * 10000n) / total) / 100
        : 0;
    return {
        left: left.toString(),
        total: total.toString(),
        percent: Math.min(100, Math.max(0, percent)),
    };
}

function MachineCard({ coin, machine, selected }) {
    const tick = machine.give_tick ?? machine.give_coin ?? '';
    const inventory = stock(machine);
    const payment = paymentCode(machine);
    const className = `${styles.machineCard} ${selected ? styles.selected : styles.dimmed}`;

    return (
        <article className={className} aria-label={`Machine ${machine.action_index}`}>
            <div className={styles.machineIdentity}>
                <TokenArt coin={coin} tick={machine.give_tick} className={styles.tokenArt} />
                <div className={styles.machineCopy}>
                    <a href={`/${coin}/token/${encodeURIComponent(tick)}`}>{tick}</a>
                    <span>
                        {machine.give_amount} per vend ·{' '}
                        <a href={`/${coin}/dispenser/${machine.action_index}`}>
                            machine #{machine.action_index}
                        </a>
                    </span>
                </div>
            </div>
            <div className={styles.priceLine}>
                <strong>
                    {hasFiatPrice(machine)
                        ? `${machine.fiat_amount} ${machine.fiat_code}`
                        : `${machine.get_amount} ${payment}`}
                </strong>
                <span>{inventory.left} left</span>
            </div>
            {hasFiatPrice(machine) ? (
                <p className={styles.oraclePrice}>
                    priced in {machine.fiat_code}, charged at the oracle rate
                </p>
            ) : null}
            <div
                className={styles.stockTrack}
                role="progressbar"
                aria-label={`${tick} stock`}
                aria-valuemin="0"
                aria-valuemax={inventory.total}
                aria-valuenow={inventory.left}
            >
                <span style={{ width: `${inventory.percent}%` }} />
            </div>
        </article>
    );
}

function nonzero(value) {
    return /^\d+(?:\.\d+)?$/.test(String(value)) && /[1-9]/.test(String(value));
}

function Receipt({ amount, payWith, plan, machineCount, coin }) {
    return (
        <aside className={styles.receipt} aria-labelledby="receipt-title">
            <h2 id="receipt-title">RECEIPT PREVIEW</h2>
            <div className={styles.receiptTotal}>
                <span>You send</span>
                <strong>{amount || '0'} {payWith.code}</strong>
            </div>
            <div className={styles.receiptLines}>
                {plan.lines.map((line) => (
                    <div className={styles.receiptLine} key={line.id}>
                        <TokenArt coin={coin} tick={line.tick} className={styles.receiptIcon} />
                        <span>{line.tick}</span>
                        <strong>+{line.gets}</strong>
                    </div>
                ))}
            </div>
            {nonzero(plan.change) ? (
                <div className={styles.changeLine}>
                    <span>Change</span>
                    <strong>{plan.change} {payWith.code}</strong>
                </div>
            ) : null}
            <p>{plan.lines.length} of {machineCount} machines trigger.</p>
            {plan.next ? (
                <p>
                    Raise the amount to include {plan.next.give_tick ?? plan.next.give_coin}
                    {' '}at {plan.next.get_amount}.
                </p>
            ) : null}
        </aside>
    );
}

function EmptyState({ coin, address }) {
    return (
        <main className={styles.page}>
            <section className={styles.emptyState}>
                <h1>No open vending machines</h1>
                <p>This address does not have any machines ready to vend.</p>
                <a href={`/${coin}/address/${encodeURIComponent(address)}`}>View address details →</a>
            </section>
        </main>
    );
}

function Shop({ coin, address, machines }) {
    const active = useMemo(() => machines.filter(activeMachine), [machines]);
    const currencies = useMemo(() => currenciesFor(active, coin), [active, coin]);
    const [payCode, setPayCode] = useState(currencies[0]?.code ?? '');
    const [amount, setAmount] = useState(() => cheapestPrice(active, currencies[0]?.code));
    const payWith = currencies.find(({ code }) => code === payCode) ?? currencies[0];
    const plan = useMemo(
        () => planPayment(active, amount, payWith),
        [active, amount, payWith],
    );
    const selected = new Set(plan.lines.map((line) => String(line.id)));

    function changePayWith(code) {
        setPayCode(code);
        setAmount(cheapestPrice(active, code));
    }

    return (
        <main className={styles.page}>
            <Header coin={coin} address={address} count={active.length} />
            <Calculator
                amount={amount}
                currencies={currencies}
                payWith={payWith}
                plan={plan}
                onAmount={setAmount}
                onPayWith={changePayWith}
            />
            <div className={styles.shelf}>
                <div className={styles.machineGrid}>
                    {active.map((machine) => (
                        <MachineCard
                            coin={coin}
                            machine={machine}
                            selected={selected.has(String(machine.action_index))}
                            key={machine.action_index}
                        />
                    ))}
                </div>
                <Receipt
                    amount={amount}
                    payWith={payWith}
                    plan={plan}
                    machineCount={active.length}
                    coin={coin}
                />
            </div>
        </main>
    );
}

export function ShopPage({ coin, id, address = id, client = apiClient }) {
    const [state, setState] = useState({ loading: true, machines: [], error: null });

    useEffect(() => {
        let current = true;
        setState({ loading: true, machines: [], error: null });
        client.read(
            'addressDispensers',
            { COIN: coin, QUERY: address },
            { query: { limit: 500 } },
        ).then(
            (body) => {
                if (current) setState({ loading: false, machines: machineRows(body), error: null });
            },
            (error) => {
                if (current) setState({ loading: false, machines: [], error });
            },
        );
        return () => {
            current = false;
        };
    }, [address, client, coin]);

    if (state.loading) return <main className={styles.page}><p>Loading storefront…</p></main>;
    if (state.error) return <main className={styles.page}><p>Unable to load storefront.</p></main>;
    if (!state.machines.some(activeMachine)) return <EmptyState coin={coin} address={address} />;
    return <Shop coin={coin} address={address} machines={state.machines} />;
}
