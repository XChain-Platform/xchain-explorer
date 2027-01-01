// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Select } from '@xchain-wallet/core/ui/Select.jsx';
import { Search } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { notForSaleText, standing } from '../../dispenser/dispenser.js';
import { NAME_LIMIT, PAGE_ROWS } from '../../dispenser/offerReads.js';
import { RetryButton } from '../../dispenser/PaymentCheck.jsx';
import { PagingBar } from '../../lists/PagingBar.jsx';
import { int } from '../../parts/format.js';
import { CurrencyMenu } from './CurrencyMenu.jsx';
import { DispenserCard } from './DispenserCard.jsx';
import styles from './overview.module.css';

const COLUMNS = 3;
const ORDERS = Object.freeze([
    { value: 'oldest', label: 'Oldest first' },
    { value: 'newest', label: 'Newest first' },
    { value: 'left', label: 'Most left first' },
]);
// Prices compare only within one coin or token.
const BY_PRICE = Object.freeze({ value: 'price', label: 'Lowest price first' });

function Tools({ coin, accepted, look, onLook }) {
    const orders = look.accepts ? [...ORDERS, BY_PRICE] : ORDERS;

    function filter(key) {
        const accepts = accepted.currencies.find((currency) => currency.key === key) ?? null;
        onLook({ accepts, order: !accepts && look.order === BY_PRICE.value ? 'oldest' : look.order });
    }

    return (
        <div className={styles.tools}>
            <label className={styles.search}>
                <Search size={16} aria-hidden="true" />
                <input
                    type="search"
                    aria-label="Search a token for sale"
                    placeholder="Search a token for sale"
                    autoComplete="off"
                    spellCheck="false"
                    maxLength={NAME_LIMIT}
                    value={look.sells}
                    onChange={(event) => onLook({ sells: event.target.value })}
                />
            </label>
            {accepted.total > 1 ? (
                <div className={styles.tool}>
                    <CurrencyMenu
                        small
                        coin={coin}
                        label="Paid with"
                        all="Paid with: all"
                        options={accepted.currencies}
                        total={accepted.total}
                        value={look.accepts?.key ?? null}
                        onChange={filter}
                    />
                </div>
            ) : null}
            <div className={styles.tool}>
                <Select
                    size="md"
                    aria-label="Sort the dispensers"
                    options={orders}
                    value={look.order}
                    onChange={(event) => onLook({ order: event.target.value })}
                />
            </div>
        </div>
    );
}

// Says why no cards are there.
function NoCards({ list, unchecked, look, onLook, onRetry }) {
    if (unchecked) return <p className={styles.noCards}>The dispensers are shown again after the next check.</p>;
    if (list.failed) {
        return (
            <div className={styles.noCards}>
                <p role="status">Could not load these dispensers.</p>
                <RetryButton onRetry={onRetry} />
            </div>
        );
    }
    if (list.rows === null || list.loading) return <p className={styles.noCards}>Loading the dispensers…</p>;
    const filtered = look.sells.trim() !== '' || look.accepts;
    return (
        <div className={styles.noCards}>
            <p role="status">
                {filtered ? 'No dispenser here matches your search.' : 'No dispenser is open here now.'}
            </p>
            {filtered ? (
                <button
                    className={styles.clear}
                    type="button"
                    onClick={() => onLook({ sells: '', accepts: null, order: 'oldest' })}
                >
                    Show all dispensers
                </button>
            ) : null}
        </div>
    );
}

/**
 * Shows the dispensers paid at this address, one page at a time, with search, filter and order
 * once there is more than one.
 *
 * `reached` holds the numbers of those the payment goes to. `onLook` gets what changes in `look`.
 * `unchecked` takes the cards and their prices away while nobody may pay here.
 */
export function DispenserList({
    coin, accepted, list, unchecked, look, reached, dollars, onLook, onChoose, onRetry,
}) {
    const top = useRef(null);
    const count = accepted.dispensers;
    const many = count !== 1;
    const pages = Math.max(1, Math.ceil((list.total ?? 0) / PAGE_ROWS));
    const rows = list.failed || unchecked ? [] : list.rows ?? [];
    const past = !list.loading && !list.failed && look.page > pages;

    // The list got shorter than the page the visitor is on.
    useEffect(() => { if (past) onLook({ page: pages }); });

    function turn(page) {
        onLook({ page });
        if (top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView?.({ block: 'start' });
    }

    return (
        <section className={styles.list} aria-labelledby="shop-list" ref={top}>
            <div className={styles.listBar}>
                <h2 id="shop-list">
                    {!many ? 'Dispenser at this address' : `${count === null ? 'All' : int(count)} dispensers`}
                </h2>
                {many ? (
                    <Tools coin={coin} accepted={accepted} look={look} onLook={(next) => onLook({ page: 1, ...next })} />
                ) : null}
            </div>
            {rows.length > 0 ? (
                <div
                    className={styles.cards}
                    style={{ '--columns': Math.min(COLUMNS, count ?? COLUMNS) }}
                    aria-busy={list.loading}
                >
                    {rows.map((machine) => {
                        const held = standing(machine, coin).sale !== 'yes';
                        return (
                            <DispenserCard
                                coin={coin}
                                machine={machine}
                                dollars={dollars}
                                held={held ? notForSaleText(machine, coin) : null}
                                selected={reached.has(String(machine.action_index))}
                                onChoose={many && !held ? () => onChoose(machine) : null}
                                key={machine.action_index}
                            />
                        );
                    })}
                </div>
            ) : (
                <NoCards
                    list={list}
                    unchecked={unchecked}
                    look={look}
                    onLook={(next) => onLook({ page: 1, ...next })}
                    onRetry={onRetry}
                />
            )}
            {many && rows.length > 0 ? (
                <PagingBar
                    state={pages > 1 ? {
                        page: look.page, pages, hasPrev: look.page > 1, hasNext: look.page < pages,
                    } : null}
                    total={list.total}
                    onPage={turn}
                />
            ) : null}
        </section>
    );
}
