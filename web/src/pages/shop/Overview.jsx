// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { MapPin } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { baseOf } from '../../api/networks.js';
import { Cautions } from '../../dispenser/Cautions.jsx';
import {
    addressCautions, calculationDoubt, cancellingCautions, coinForDollars, currencyPrice, dispensersAt, expiringCautions, fiatPriced,
    missesSome, MOST_DECIMALS, notForSaleText, paymentAddress, paymentCode, readDecimals,
} from '../../dispenser/dispenser.js';
import { currencyKey, readLowestPrice, readStart } from '../../dispenser/offerReads.js';
import { PaymentAddress } from '../../dispenser/PaymentAddress.jsx';
import { PaymentCheck } from '../../dispenser/PaymentCheck.jsx';
import { PaymentQr } from '../../dispenser/PaymentQr.jsx';
import { SteadyCode } from '../../dispenser/SteadyCode.jsx';
import { ROW_LIMIT } from '../../dispenser/useAddressDispensers.js';
import { useOneRead } from '../../dispenser/useOneRead.js';
import { usePaymentChecks } from '../../dispenser/usePaymentChecks.js';
import { useTokenDecimals } from '../../dispenser/useTokenDecimals.js';
import { chainField } from '../../parts/chainField.jsx';
import { amt, int } from '../../parts/format.js';
import { LinkButton } from '../../parts/LinkButton.jsx';
import { DispenserList } from './DispenserList.jsx';
import { machineRows } from './machineRows.js';
import { NoResult, openText, overpaidText, PaymentResult, shortName, UnsureNote } from './PaymentResult.jsx';
import {
    amountsToAsk, amountToReach, fixedPrices, judgePayment, largestSure, lowestQuote, smallestSure,
} from './planPayment.js';
import { SendChoice } from './SendChoice.jsx';
import styles from './overview.module.css';

const HELD_SHOWN = 3;
// A token name longer than this needs more than one line in the payment box.
const LONG_NAME = 20;
const NO_ROWS = Object.freeze([]);

// Measures prices alone. The chain took them, so they fit the token however fine it is.
function forPrices(payWith) {
    return { ...payWith, decimals: payWith.decimals ?? MOST_DECIMALS };
}

// Collects every number of decimals that somebody names. More than one leaves them unknown.
function namedDecimals(currency, machines) {
    const named = new Set([currency.decimals, ...machines.map((machine) => readDecimals(machine.get_decimals))]);
    named.delete(null);
    return [...named];
}

// Names what a dispenser takes when it is not among the coins and tokens that were read.
function currencyOf(machine) {
    return {
        key: currencyKey(machine), code: paymentCode(machine), token: Boolean(machine.get_tick),
        decimals: readDecimals(machine.get_decimals), count: 1,
    };
}

function sameMachine(left, right) {
    return String(left?.action_index) === String(right?.action_index);
}

// Tells whether a payment gets to a dispenser, also where its answer stays open.
function getsTo(plan, machine) {
    return !plan.beyond && (sameMachine(plan.uncertain?.machine, machine)
        || plan.lines.some(({ id }) => String(id) === String(machine.action_index)));
}

// Says what the amount does that a chosen card has set.
function chosenText({ machine, known, missing }, plan, amount, payWith) {
    const name = `Dispenser #${machine.action_index}`;
    if (!known) {
        return missing
            ? `${name} comes after the ${ROW_LIMIT} oldest ones that take ${payWith.code}, so nobody can say here `
                + 'what a payment buys there.'
            : `${name} does not sell any more.`;
    }
    if (fiatPriced(machine)) return `${name} has no fixed price in ${payWith.code}, so no exact amount can be set.`;
    if (!getsTo(plan, machine)) {
        return `No exact amount is sure to reach ${name}.${plan.lines.length > 0 && !plan.beyond
            ? ` For ${amount} ${payWith.code} you get this instead:` : ''}`;
    }
    return plan.lines.length > 1 || (plan.lines.length === 1 && plan.uncertain)
        ? `${amount} ${payWith.code} is the smallest payment that reaches ${name}. It buys:`
        : null;
}

// Keeps one dispenser for each reason why its answer stays open for every amount.
function openAnswers(machines, coin) {
    const doubts = new Map();
    for (const machine of machines) {
        const doubt = calculationDoubt(machine, coin);
        if (doubt && !doubts.has(doubt)) doubts.set(doubt, { machine, doubt });
    }
    return [...doubts.values()];
}

function Facts({ coin, accepted, rows }) {
    const { dispensers, currencies, total } = accepted;
    const sold = new Set(rows.map(({ give_tick: tick }) => tick));
    const allRead = rows.length > 0 && rows.length === dispensers;
    const sells = accepted.sells ?? (allRead ? sold.size : null);
    const forSale = sells === 1 && sold.size > 0 ? [...sold][0] : `${int(sells)} tokens`;
    return (
        <dl className={styles.facts}>
            <div><dt>Blockchain</dt><dd>{chainField(coin)}</dd></div>
            {dispensers === null ? null : (
                <div><dt>Open</dt><dd>{int(dispensers)} {dispensers === 1 ? 'dispenser' : 'dispensers'}</dd></div>
            )}
            {sells === null ? null : <div><dt>For sale</dt><dd title={forSale}>{forSale}</dd></div>}
            <div>
                <dt>Paid with</dt>
                <dd title={total === 1 ? currencies[0].code : undefined}>
                    {total === 1 ? currencies[0].code : `${int(total)} coins and tokens`}
                </dd>
            </div>
        </dl>
    );
}

// Names a price in a currency, and about how much coin that is as far as the rate is known.
function Quote({ machine, lowest, dollars }) {
    const about = coinForDollars(machine, dollars);
    return (
        <p className={styles.exactly}>
            {lowest ? 'Lowest price' : 'Price'}
            <strong><span>{currencyPrice(machine)}</span></strong>
            {about ? <span>about {amt(about)} {paymentCode(machine)} now</span> : null}
        </p>
    );
}

// Shows where to pay and how much, or why no payment details can be shown.
function Purchase({ coin, address, asked, quote, payWith, checks, loading, ready, nothing, choice, input }) {
    const { exact, inCode } = asked;
    if (!ready) {
        return (
            <SteadyCode className={styles.noPayment} input={input}>
                {nothing ? <p>There is nothing to pay for with {payWith.code} right now.</p> : (
                    <PaymentCheck
                        actionsClass={styles.actions}
                        loading={loading}
                        stale={checks.stale}
                        subject="the payment details"
                        onRetry={checks.retry}
                    />
                )}
            </SteadyCode>
        );
    }
    return (
        <SteadyCode
            className={`${styles.purchase} ${payWith.code.length > LONG_NAME ? styles.longName : ''}`.trim()}
            input={input}
        >
            <PaymentQr coin={coin} address={address} amount={inCode} choice={choice} />
            <span className={styles.eyebrow}>How to buy</span>
            {exact === null ? quote ?? <p className={styles.exactly}>Send to this address</p> : (
                <p className={styles.exactly}>
                    Send exactly
                    <strong title={payWith.code}><span>{exact}</span> <span>{shortName(payWith.code, LONG_NAME)}</span></strong>
                </p>
            )}
            <PaymentAddress className={styles.payTo} address={address} />
            {payWith.token ? (
                <p className={styles.tokenNote}>
                    {payWith.code.length > LONG_NAME
                        ? `Do not send ${baseOf(coin) ?? coin}. Send the token ${payWith.code}.`
                        : `Send the token ${payWith.code}, not ${baseOf(coin) ?? coin}.`}
                </p>
            ) : null}
        </SteadyCode>
    );
}

// Says why nothing of what takes this coin or token is for sale.
function NothingForSale({ coin, code, held, missing }) {
    return (
        <>
            <p>
                {missing
                    ? `None of the ${ROW_LIMIT} oldest dispensers that take ${code} sells now.`
                    : `No dispenser that takes ${code} sells now.`}
            </p>
            {held.slice(0, HELD_SHOWN).map((machine) => (
                <p key={machine.action_index}>
                    Dispenser #{machine.action_index}: {notForSaleText(machine, coin)}
                </p>
            ))}
        </>
    );
}

// Brings the payment box back to the visitor without moving a page that shows it already.
function showPayment(box) {
    if (!box) return;
    const { top, bottom } = box.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) {
        const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        box.scrollIntoView?.({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    }
    box.focus({ preventScroll: true });
}

/**
 * Shows every dispenser paid at one address: what to send, what it buys, where to pay, and the
 * list to choose from.
 *
 * It opens with the lowest price at which something sells. An amount without a sure result keeps the
 * code and the address, without an exact amount and with a sentence before them. Without a fresh
 * check the amount stays as the visitor left it, and the code goes away. `memory` holds what the visitor chose while this page is away. `held` draws the
 * page for an address where nothing is for sale, with what it holds back, and `waiting` the one before the first answers.
 */
export function Overview({
    client, coin, address, offers, look, onLook, memory, choice, held, waiting,
}) {
    const { accepted, list, lookAgain } = offers;
    const { currencies } = accepted;
    // What the visitor wants to send. An `amount` of null is filled in once, with the next answer.
    const [wanted, setWanted] = useState(memory.current ?? {
        currency: currencies[0], amount: null, machine: null,
    });
    const [filled, setFilled] = useState({ wanted: null, key: null, amount: null });
    memory.current = wanted;
    const box = useRef(null);
    const called = useRef(false);
    const rate = useRef(null);

    const kept = currencies.find(({ key }) => key === wanted.currency.key)
        ?? (accepted.total > currencies.length ? wanted.currency : null);
    const sent = kept ?? currencies[0];
    const checks = usePaymentChecks(client, coin, address, sent);
    const { pending, blockTime, loadedAt, rounds, body } = checks;
    if (checks.dollars !== null) rate.current = checks.dollars;

    const fresh = !checks.loading && !checks.failed;
    // Another choice keeps the address and the list in view while its reads run. A failed or an old
    // check takes them away until the next good one.
    const [first, setFirst] = useState(true);
    const [trusted, setTrusted] = useState(false);
    if (fresh !== trusted && (fresh || checks.failed || checks.returning)) setTrusted(fresh);
    const machines = useMemo(() => machineRows(body), [body]);
    const cards = useMemo(() => machineRows(list.rows ?? NO_ROWS), [list.rows]);
    const { here: active, rivals, heldHere } = dispensersAt(machines, coin, address);
    const missing = missesSome(body);
    const named = namedDecimals(sent, machines);
    const unnamed = fresh && named.length === 0 ? sent.code : null;
    const precision = useTokenDecimals(client, coin, unnamed, checks.attempt, rounds);
    const payWith = { ...sent, decimals: named.length > 1 ? null : named[0] ?? precision.decimals };

    function planWith(currency) {
        return (amount) => judgePayment(rivals, amount, currency, { coin, missing });
    }

    // Names the amount to start with: the one that reaches a chosen dispenser, or the lowest price,
    // whether its result is sure or not.
    function firstAmount(machine) {
        const currency = forPrices(payWith);
        if (!machine) return lowest;
        if (fiatPriced(machine)) return '';
        if (!active.some((other) => sameMachine(other, machine))) return missing ? machine.get_amount : '';
        const reaching = amountToReach(rivals, machine, currency);
        return reaching && getsTo(planWith(currency)(reaching), machine) ? reaching : machine.get_amount;
    }

    // An amount counts only in what it was typed for.
    const typed = kept ? wanted.amount : null;
    const chosen = kept ? wanted.machine : null;
    const isFilled = filled.wanted === wanted && filled.key === sent.key;
    const amount = typed ?? (isFilled ? filled.amount : null);
    const nothing = body !== null && !checks.returning && active.length === 0;
    const empty = (fresh || nothing) && amount === null && !chosen;
    const subject = useMemo(() => ({ wanted, key: sent.key }), [wanted, sent.key]);
    // A dispenser nobody read can sell for less, and the list knows the lowest price of all.
    const listed = useOneRead(subject, empty && missing, (signal) => readLowestPrice(client, coin, address, sent, signal));
    const lowest = fixedPrices([...active, ...(listed.value === null ? [] : [{ get_amount: listed.value }])])[0] ?? '';
    // Nothing that takes the first one has a fixed price, and the visitor has not chosen yet.
    const start = useOneRead(
        subject,
        first && empty && !listed.loading && accepted.total > 1 && !wanted.sought && (nothing || lowest === ''),
        (signal) => readStart(client, coin, address, currencies, signal),
    );
    const seeking = listed.loading || start.loading;
    const next = first && empty && !wanted.sought && start.value !== null && start.value.key !== sent.key ? start.value : null;
    if (fresh && amount === null && active.length > 0 && !seeking && !next) {
        setFilled({ wanted, key: sent.key, amount: firstAmount(chosen) });
    }

    const plan = planWith(payWith)(amount ?? '');
    const emptied = nothing && machines.length === 0;
    if (next) setWanted({ currency: next, amount: null, machine: null, sought: true });
    else if (fresh && first && !seeking) setFirst(false);
    const gone = useRef(false);
    gone.current = emptied;
    useEffect(() => { if (rounds > 0) lookAgain(gone.current); }, [lookAgain, rounds]);
    // Waits for the new page, as a warning that goes away above the box moves it.
    useEffect(() => {
        if (called.current) showPayment(box.current);
        called.current = false;
    });
    const ready = fresh && !nothing && amount !== null && !plan.unchecked;
    const blank = (amount ?? '').trim() === '';
    const reachedRows = blank ? active : active.filter((machine) => getsTo(plan, machine));
    const from = fixedPrices(active)[0] ?? '';

    const doubts = blank ? openAnswers(active, coin) : [];
    const amountCautions = [
        ...doubts.map((uncertain) => openText({ uncertain, lines: [] })),
        plan.uncertain && !plan.beyond && openText(plan),
        overpaidText(plan, payWith),
    ].filter(Boolean);

    // Names an amount with a sure result for one without: the nearest below it, or the smallest.
    function sureAmount() {
        return largestSure(amount, planWith(payWith)) || smallestSure(active, planWith(payWith));
    }

    // Without an amount a price in a currency is named: of the chosen one, or the lowest of all.
    const own = chosen && active.find((machine) => sameMachine(machine, chosen));
    const quotes = own ? [own] : from === '' ? active : [];
    const quoted = blank ? lowestQuote(quotes) : null;

    function change(next) {
        setWanted({ currency: sent, machine: null, ...next });
    }

    function choose(machine) {
        const key = currencyKey(machine);
        change({
            currency: currencies.find((currency) => currency.key === key) ?? currencyOf(machine),
            amount: null,
            machine,
        });
        called.current = true;
    }

    if (nothing && accepted.total === 1 && !missing) return held(heldHere, checks.retry);
    if (first && (!nothing || seeking || next)) return waiting(checks.loading || seeking || next !== null, checks.retry);

    const settling = trusted && checks.loading;
    // The chain's own spelling counts, not the one in the address bar.
    const payTo = paymentAddress(active[0] ?? cards[0]) ?? address;

    return (
        <main className={styles.page}>
            <div className={styles.upper}>
                <div className={styles.backdrop} aria-hidden="true" />
                <div className={styles.who}>
                    <div>
                        <span className={styles.eyebrow}>Dispensers at this address</span>
                        <h1>{payTo}</h1>
                    </div>
                    <LinkButton icon={MapPin} href={`/${coin}/address/${encodeURIComponent(address)}`}>
                        Address details
                    </LinkButton>
                </div>
                <Facts coin={coin} accepted={accepted} rows={cards} />
                <SendChoice
                    coin={coin}
                    amount={amount}
                    currencies={currencies}
                    total={accepted.total}
                    payWith={payWith}
                    gone={kept ? null : wanted.currency.code}
                    onAmount={(value) => change({ amount: value })}
                    onPayWith={(key) => change({
                        currency: currencies.find((currency) => currency.key === key), amount: null,
                    })}
                >
                    {ready && !plan.sure ? (
                        <UnsureNote
                            amount={amount}
                            plan={plan}
                            quoted={quoted !== null}
                            offered={sureAmount()}
                            code={payWith.code}
                            onAmount={(value) => change({ amount: value })}
                        />
                    ) : null}
                </SendChoice>
                <div className={styles.cautions}>
                    {/* A wide screen shows these in the receipt, where they do not move what is typed. */}
                    <div className={styles.amountCautions}><Cautions texts={ready ? amountCautions : []} /></div>
                    <Cautions texts={ready ? [
                        ...cancellingCautions(reachedRows, coin),
                        ...expiringCautions(reachedRows),
                        ...addressCautions({ pending: payWith.token ? pending : 0, blockTime, loadedAt }),
                    ] : []}
                    />
                </div>
                <div className={styles.pay} ref={box} role="region" aria-label="Payment" tabIndex={-1}>
                    <Purchase
                        coin={coin}
                        address={payTo}
                        asked={amountsToAsk(plan, amount ?? '', payWith)}
                        quote={quoted && <Quote machine={quoted} lowest={quotes.length > 1} dollars={checks.dollars} />}
                        payWith={payWith}
                        checks={checks}
                        loading={checks.loading || (fresh && (precision.loading || amount === null))}
                        ready={ready}
                        nothing={nothing}
                        choice={choice}
                        input={wanted}
                    />
                </div>
                <div className={styles.receipt}>
                    {ready ? (
                        <PaymentResult
                            coin={coin}
                            amount={amount}
                            payWith={payWith}
                            plan={plan}
                            machines={active}
                            doubts={doubts}
                            from={from}
                            chosenText={chosen && chosenText({
                                machine: chosen,
                                known: active.some((machine) => sameMachine(machine, chosen)),
                                missing,
                            }, plan, amount, payWith)}
                        />
                    ) : (
                        <NoResult loading={checks.loading || precision.loading || (fresh && !nothing && amount === null)}>
                            {nothing ? (
                                <NothingForSale coin={coin} code={payWith.code} held={heldHere} missing={missing} />
                            ) : null}
                        </NoResult>
                    )}
                </div>
            </div>
            <DispenserList
                coin={coin}
                accepted={accepted}
                list={{ ...list, rows: list.rows && cards }}
                unchecked={!fresh && !settling && !nothing}
                look={look}
                reached={new Set(ready && !plan.beyond ? plan.lines.map(({ id }) => String(id)) : [])}
                dollars={rate.current}
                onLook={onLook}
                onChoose={choose}
                onRetry={offers.readList}
            />
        </main>
    );
}
