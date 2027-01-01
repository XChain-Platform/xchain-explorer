// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { MOST_DECIMALS } from '../../dispenser/dispenser.js';
import { CurrencyMenu } from './CurrencyMenu.jsx';
import { Currency } from './TokenArt.jsx';
import styles from './overview.module.css';

// Digits before the point of the largest amount a token can have.
const WHOLE_DIGITS = 20;

/**
 * Lets the visitor type how much to send and choose what, where there is a choice.
 *
 * `amount` is null while the amount for a new choice is still on its way. `gone` names what the
 * visitor chose before, once nothing here takes it any more. `children` is what to know about the
 * amount before the payment.
 */
export function SendChoice({ coin, amount, currencies, total, payWith, gone = null, onAmount, onPayWith, children = null }) {
    const longest = WHOLE_DIGITS + 1 + (payWith.decimals ?? MOST_DECIMALS);
    return (
        <section className={styles.choice} aria-labelledby="shop-send">
            <h2 id="shop-send">You send</h2>
            <input
                className={styles.amount}
                aria-label="Amount to send"
                aria-describedby="shop-unit"
                inputMode="decimal"
                autoComplete="off"
                placeholder={amount === null ? '' : '0'}
                maxLength={longest}
                value={amount ?? ''}
                onChange={(event) => onAmount(event.target.value.slice(0, longest))}
            />
            <div className={styles.unit} id="shop-unit">
                {total > 1 ? (
                    <CurrencyMenu
                        coin={coin}
                        label="What to send"
                        options={currencies}
                        total={total}
                        value={payWith.key}
                        onChange={onPayWith}
                    />
                ) : <span className={styles.only}><Currency coin={coin} currency={payWith} /></span>}
            </div>
            {gone ? <p className={styles.gone}>No dispenser at this address takes {gone} now.</p> : null}
            <div className={styles.note} aria-live="polite">{children}</div>
        </section>
    );
}
