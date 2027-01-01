// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { counted, dispenserPath, fiatPriced, limitsBuyers, oraclePriced } from '../../dispenser/dispenser.js';
import { ROW_LIMIT } from '../../dispenser/useAddressDispensers.js';
import { DispenserBadges } from './DispenserCard.jsx';
import { grouped, sumsOf } from './receiptSums.js';
import { TokenArt } from './TokenArt.jsx';
import styles from './receipt.module.css';

// The most letters of a token name inside a sentence.
const NAME_LENGTH = 32;

/** Shortens a very long token name to its beginning and its end. */
export function shortName(code, length = NAME_LENGTH) {
    return code.length > length ? `${code.slice(0, length - 9)}…${code.slice(-8)}` : code;
}

function nonzero(value) {
    return /[1-9]/.test(String(value));
}

/** Says why the result, or the rest of it, is open until the payment arrives. */
export function openText({ uncertain, lines }) {
    const start = lines.length > 0 ? 'The rest depends' : 'It depends';
    const name = `Dispenser #${uncertain.machine.action_index}`;
    if (fiatPriced(uncertain.machine)) {
        const what = oraclePriced(uncertain.machine) ? 'price' : 'rate';
        return `${start} on the ${what} when your payment arrives: ${name} ${uncertain.doubt}. `
            + 'A payment below its price buys nothing there and is not returned.';
    }
    if (limitsBuyers(uncertain.machine)) {
        return `${start} on your address: ${name} ${uncertain.doubt}. If yours is not one of them, `
            + 'it gives you nothing and your payment is not returned.';
    }
    return `${start} on ${name}, which comes first and ${uncertain.doubt} right now.`;
}

/** Says what of a payment is lost, or null when nothing is. */
export function overpaidText({ uncertain, lines, change }, { code }) {
    return !uncertain && lines.length > 0 && nonzero(change)
        ? `${change} ${shortName(code)} of it buys nothing more and is not returned.` : null;
}

// Says what is missing for a first purchase.
function nothingText({ amount, from, payWith: { code, decimals } }) {
    if (amount.trim() === '') return `Enter how much ${code} you want to send.`;
    if (!/^\d+(?:\.\d*)?$/.test(amount.trim())) return 'Write the amount as a number with a point, such as 0.5.';
    if ((amount.trim().split('.')[1] ?? '').replace(/0+$/, '').length > decimals) {
        return `${code} has at most ${counted(decimals, 'decimal')}.`;
    }
    return from ? `Not enough for a purchase yet. It starts at ${from} ${code}.` : 'This payment buys nothing.';
}

function Tokens({ coin, tokens }) {
    return (
        <ul className={styles.tokens} aria-label="Tokens you get">
            {tokens.map(({ key, tick, text }) => (
                <li key={key}>
                    <TokenArt coin={coin} tick={tick} className={styles.icon} />
                    <strong>{text}</strong>
                </li>
            ))}
        </ul>
    );
}

function Reached({ coin, lines, machineOf, code }) {
    return (
        <ul className={styles.reached} aria-label="Dispensers this payment reaches">
            {lines.map((line) => (
                <li key={line.id}>
                    <span>
                        <a href={dispenserPath(coin, line.id)}>Dispenser #{line.id}</a>
                        <DispenserBadges coin={coin} machine={machineOf(line.id)} urgentOnly />
                    </span>
                    <span title={line.tick}>{line.ownership ? line.gets : grouped(line.gets)} {line.tick}</span>
                    <small>
                        {counted(line.vends, 'purchase')}
                        <span className={styles.unseen}> for </span>
                    </small>
                    <small>{line.spends} {code}</small>
                </li>
            ))}
        </ul>
    );
}

// Says in one sentence what the page cannot promise for a payment.
function unsureText({ amount, plan, quoted }) {
    if (quoted) return 'This page cannot say for sure what a payment buys here, as the rate counts when it arrives.';
    if (amount.trim() === '') return 'Enter an amount to see what it buys before you pay.';
    return plan.uncertain
        ? 'This page cannot say for sure what this amount buys, and no payment is returned.'
        : 'This amount buys nothing, and no payment is returned.';
}

/**
 * Stands before the code on every screen while the result of a payment is not sure.
 *
 * `quoted` tells that only prices in a currency are left to name. `offered` is an amount with a
 * sure result, if there is one.
 */
export function UnsureNote({ amount, plan, quoted, offered, code, onAmount }) {
    return (
        <div className={styles.unsure}>
            <p>{unsureText({ amount, plan, quoted })}</p>
            {offered ? (
                <button className={styles.useAmount} type="button" onClick={() => onAmount(offered)}>
                    Use {offered} {shortName(code)}
                </button>
            ) : null}
        </div>
    );
}

// Says why there is no result at all while something is still missing for one.
function Waiting({ loading }) {
    return loading ? <p>Loading what the payment buys…</p> : (
        <p role="status">What the payment buys could not be checked. Do not pay before this page shows it.</p>
    );
}

function Frame({ single = false, count, end, children }) {
    return (
        <section
            className={`${styles.receipt} ${single ? styles.single : ''}`.trim()}
            aria-label="What the payment buys"
        >
            <header className={styles.head}>
                <h2>You get</h2>
                {count ? <span>{count}</span> : null}
            </header>
            {/* The keyboard scrolls the lines once they have the focus. */}
            <div className={styles.body} tabIndex={0} role="group" aria-label="Receipt">{children}</div>
            {end}
        </section>
    );
}

/** Stands in the place of the receipt without an answer that could fill it. */
export function NoResult({ loading = false, children = null }) {
    return <Frame><div className={styles.text}>{children ?? <Waiting loading={loading} />}</div></Frame>;
}

/**
 * Says for exactly one payment what it buys like a receipt: the sums first, then where, with the
 * total always in view.
 *
 * `plan.beyond` tells that the payment can reach dispensers nobody read: then there is no result.
 * `doubts` are the dispensers whose answer stays open for every amount, told while none is typed.
 */
export function PaymentResult({
    coin, amount, payWith, plan, machines, doubts, from, chosenText,
}) {
    const { code } = payWith;
    const lines = plan.beyond ? [] : plan.lines;
    const nothing = lines.length === 0 && !plan.uncertain;
    const tokens = sumsOf(lines);
    const where = counted(lines.length, 'dispenser');
    const overpaid = overpaidText(plan, payWith);
    const open = plan.uncertain && !plan.beyond ? [plan] : nothing ? doubts.map((uncertain) => ({ uncertain, lines: [] })) : [];
    return (
        <Frame
            single={lines.length === 1 && !plan.uncertain && !chosenText}
            count={lines.length > 0 ? counted(tokens.length, 'token') : null}
            end={lines.length > 0 ? (
                <footer className={styles.end}>
                    <span>{where}</span>
                    <strong title={code}>{plan.spent} {code}</strong>
                    {overpaid ? <em className={`${styles.overpaid} ${styles.wide}`}>{overpaid}</em> : null}
                </footer>
            ) : null}
        >
            <div className={styles.text} aria-live="polite">
                {lines.length > 0 ? (
                    <p className={styles.unseen}>
                        You get {tokens.slice(0, 3).map(({ text }) => text).join(', ')}
                        {tokens.length > 3 ? ` and ${counted(tokens.length - 3, 'more token')}` : ''} from {where}.
                    </p>
                ) : null}
                {chosenText ? <p>{chosenText}</p> : null}
                {plan.beyond ? (
                    <p>
                        This amount can reach dispensers after the {ROW_LIMIT} oldest ones that take {code}.
                        {' '}What it buys there cannot be shown here.
                    </p>
                ) : null}
                {nothing ? <p>{nothingText({ amount, from, payWith })}</p> : null}
                {/* A phone shows these sentences before the code instead. */}
                {open.map((part) => <p className={styles.wide} key={part.uncertain.doubt}>{openText(part)}</p>)}
                {open.length > 0 ? (
                    <p className={styles.narrow}>{lines.length > 0 ? 'The rest' : 'What you get'} is open, as said above.</p>
                ) : null}
                {plan.uncertain && !plan.beyond ? <DispenserBadges coin={coin} machine={plan.uncertain.machine} urgentOnly /> : null}
            </div>
            {lines.length > 0 ? (
                <>
                    <Tokens coin={coin} tokens={tokens} />
                    <div className={styles.from}>
                        <h3>From {where}</h3>
                        <Reached
                            coin={coin}
                            lines={lines}
                            machineOf={(id) => machines.find(({ action_index: index }) => String(index) === String(id))}
                            code={code}
                        />
                    </div>
                </>
            ) : null}
        </Frame>
    );
}
