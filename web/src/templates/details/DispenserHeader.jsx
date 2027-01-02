// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ReceiptText, Store } from 'lucide-react';
import {
    actionPath,
    beingCancelled,
    COIN_WAITING_TEXT,
    coinForDollars,
    counted,
    dispenserRows,
    dispensersAt,
    fiatPriced,
    isDispenser,
    limitsBuyers,
    missesSome,
    notForSaleText,
    oraclePriced,
    paidInCoin,
    paymentCautions,
    paymentCode,
    purchasesLeft,
    sellsOwnership,
    servedAfterOthers,
    shopPath,
} from '../../dispenser/dispenser.js';
import { Cautions } from '../../dispenser/Cautions.jsx';
import { closingBadge } from '../../dispenser/closing.js';
import { latestAnswer } from '../../dispenser/latestAnswer.js';
import { PaymentAddress } from '../../dispenser/PaymentAddress.jsx';
import { PaymentCheck, RetryButton } from '../../dispenser/PaymentCheck.jsx';
import { PaymentQr, useCodeContent } from '../../dispenser/PaymentQr.jsx';
import { SteadyCode } from '../../dispenser/SteadyCode.jsx';
import { ROW_LIMIT } from '../../dispenser/useAddressDispensers.js';
import { usePaymentChecks } from '../../dispenser/usePaymentChecks.js';
import { chainField } from '../../parts/chainField.jsx';
import { fieldText } from '../../links/FieldLink.jsx';
import { LinkButton, LinkButtons } from '../../parts/LinkButton.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';

import { apiClient } from '../../api/client.js';
import { tokenIconUrl } from '../../actions/TokenIcon.jsx';
import { multiplyDecimals } from '../../money/decimal.js';
import { amt, int } from '../../parts/format.js';
import styles from './dispenserHeader.module.css';

const DASH = '–';
const TOKEN_DECIMALS = 18;
const LONG_NAME = 60;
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

// Names a price in a currency, and the coin amount only as far as the rate is known.
function FiatPrice({ data, dollars }) {
    const asset = paymentCode(data);
    const about = coinForDollars(data, dollars);
    return (
        <div className={styles.price}>
            <strong>
                {oraclePriced(data)
                    ? `Oracle price in ${data.fiat_code}`
                    : `${amt(data.fiat_amount)} ${data.fiat_code ?? ''}`.trim()}
            </strong>
            {about ? <span>about {amt(about)} {asset}</span> : null}
        </div>
    );
}

// Warns that the coin amount of a price in a currency is open until the payment.
function rateCaution(data, dollars) {
    const about = coinForDollars(data, dollars);
    return `${about ? '' : `Paid in ${paymentCode(data)}. `}`
        + 'The exact rate counts at the moment of payment. Less may buy nothing.';
}

function Price({ data, dollars }) {
    if (fiatPriced(data)) return <FiatPrice data={data} dollars={dollars} />;
    return (
        <div className={styles.price}>
            <strong>{`${amt(data.get_amount, TOKEN_DECIMALS)} ${paymentCode(data)}`.trim()}</strong>
        </div>
    );
}

// Stands in the payment box where there is nothing to pay to.
function NoPayment({ data, coin, sale, beyond, loading, stale, onRetry }) {
    if (beyond) {
        return (
            <>
                <strong className={styles.noSale}>Not checked here</strong>
                <p className={styles.notForSale}>
                    This address has more than {ROW_LIMIT} open dispensers. Only the oldest {ROW_LIMIT} are
                    checked here and this one is newer, so this page does not show how to pay it.
                </p>
            </>
        );
    }
    if (sale === 'yes') {
        return (
            <PaymentCheck
                className={styles.notForSale}
                actionsClass={styles.actions}
                loading={loading}
                stale={stale}
                subject="the payment details"
                onRetry={onRetry}
            />
        );
    }
    return (
        <>
            <strong className={styles.noSale}>Not for sale</strong>
            <p className={styles.notForSale}>{notForSaleText(data, coin)}</p>
            {sale === 'unsure' ? (
                <div className={styles.actions}><RetryButton onRetry={onRetry} /></div>
            ) : null}
        </>
    );
}

// Shows where to pay, or why no payment details can be shown.
function Purchase({ data, judged, coin, sale, beyond, payable, leads, checks, onRetry }) {
    const choice = useCodeContent();
    // Nobody can say here what a payment buys that an older dispenser may take or a list may refuse.
    const exact = !fiatPriced(data) && !leads && !limitsBuyers(data);
    return (
        <SteadyCode className={styles.purchase}>
            {payable ? (
                <PaymentQr
                    coin={coin}
                    address={data.get_address}
                    // A wallet reads the amount as coin, so a price in a token stays out of the code.
                    amount={exact && paidInCoin(data) ? data.get_amount : null}
                    choice={choice}
                />
            ) : null}
            <span className={styles.label}>How to buy</span>
            {payable ? (
                <>
                    <span className={styles.sendExactly}>{exact ? 'Send exactly' : 'Price'}</span>
                    <Price data={data} dollars={checks.dollars} />
                    <PaymentAddress className={styles.address} address={data.get_address} />
                </>
            ) : (
                <div className={styles.noPayment}>
                    <NoPayment
                        data={judged}
                        coin={coin}
                        sale={sale}
                        beyond={beyond}
                        loading={checks.loading}
                        stale={checks.stale}
                        onRetry={onRetry}
                    />
                </div>
            )}
        </SteadyCode>
    );
}

// `told` leaves out what the note above the warnings has said already.
function openText({ count: here, held, missing }, told) {
    if (here === null) return `This address has ${DASH} open dispensers.`;
    if (here === 0) {
        if (missing) return 'This address has more dispensers than could be checked.';
        return held > 0
            ? 'No dispenser at this address is for sale now.'
            : 'This address has no open dispensers.';
    }
    const many = !told && (here > 1 || held > 0 || missing) ? ' One payment can buy from more than one.' : '';
    return `This address has ${missing ? 'at least ' : ''}${counted(here, 'open dispenser')}.${many}`;
}

// Answers a typed number that belongs to another action, without anything to pay to.
function NotADispenser({ data, coin }) {
    return (
        <div className={styles.wrapper}>
            <section className={styles.note}>
                <h1 className={styles.number}>Number {data.action_index} is not a dispenser</h1>
                <LinkButton icon={ReceiptText} href={actionPath(coin, data.action_index)}>
                    View transaction
                </LinkButton>
            </section>
        </div>
    );
}

export function DispenserHeader(props) {
    return isDispenser(props.data) ? <Ticket {...props} /> : <NotADispenser {...props} />;
}

// Leads to the overview where the price alone does not say what a payment buys.
function OtherDispensers({ coin, address }) {
    return (
        <div className={styles.others}>
            <p>
                This address has several dispensers, and an older one may take your payment first.
                The overview shows what an amount buys where that is sure.
            </p>
            <LinkButton primary icon={Store} href={shopPath(coin, address)}>See what you get</LinkButton>
        </div>
    );
}

// Counts what the address sells, and tells whether an older dispenser can take the payment.
function addressOffers(data, coin, body) {
    if (!body) return { count: null, held: 0, missing: false, servedLater: false };
    const rows = dispenserRows(body);
    const { here, heldHere, rivals } = dispensersAt(rows, coin, data.get_address);
    const missing = missesSome(body);
    // The rows come oldest first, so an unread older one exists only past the last row.
    const unread = missing && Number(data.action_index) > Number(rows.at(-1)?.action_index ?? 0);
    return {
        count: here.length,
        held: heldHere.length,
        missing,
        servedLater: unread || servedAfterOthers(data, rivals),
    };
}

function Ticket({ data: page, coin, client, onReload }) {
    const checks = usePaymentChecks(client, coin, page.get_address);
    const { shown: data, judged, sale, beyond } = latestAnswer(page, coin, checks.body);
    const offers = addressOffers(data, coin, checks.body);
    const state = data.state ?? {};
    const status = state.status ?? data.status;
    const giveTick = assetName(data.give_tick, data.give_coin);
    const ownership = sellsOwnership(data);
    const purchases = purchasesLeft(data);
    const left = ownership ? Number(purchases) : ratio(state.give_remaining, data.give_amount);
    const loaded = ownership ? 1 : ratio(data.give_escrow, data.give_amount);
    const sold = left === null || loaded === null ? null : Math.max(0, loaded - left);
    const earned = sold === null || fiatPriced(data)
        ? null
        : multiplyDecimals(String(sold), data.get_amount);
    const stockPercent = left === null || loaded === null || loaded <= 0
        ? 0
        : Math.min(100, Math.max(0, (left / loaded) * 100));
    const isOpen = String(status).toLowerCase() === 'open';
    const titleId = `dispenser-${data.action_index}`;
    const payable = sale === 'yes' && !checks.loading && !checks.failed;
    const leads = payable && offers.servedLater;
    const cautions = payable ? paymentCautions(data, checks, coin) : [];
    if (payable && fiatPriced(data)) cautions.unshift(rateCaution(data, checks.dollars));

    function retry() {
        checks.retry();
        onReload?.();
    }

    return (
        <div className={styles.wrapper}>
            <section
                className={styles.ticket}
                aria-labelledby={titleId}
            >
                <div className={styles.offer}>
                    <SheetRows rows={[{ label: 'Blockchain', value: chainField(coin) }]} />
                    <div className={styles.offerHeading}>
                        <span className={styles.label}>What you get</span>
                        <div className={styles.machineStatus}>
                            <span
                                className={`${styles.status} ${isOpen ? styles.open : ''}`.trim()}
                            >
                                {beingCancelled(data) ? closingBadge(data, coin) : titleCase(status)}
                            </span>
                            <h1 id={titleId} className={styles.number}>
                                Dispenser #{data.action_index}
                            </h1>
                        </div>
                    </div>

                    <div className={`${styles.identity} ${giveTick.length > LONG_NAME ? styles.longName : ''}`.trim()}>
                        <TokenArt coin={coin} tick={data.give_tick} />
                        <div className={styles.identityText}>
                            <div>
                                <a
                                    className={styles.tokenLink}
                                    href={
                                        `/${encodeURIComponent(coin)}/token/`
                                        + encodeURIComponent(data.give_tick)
                                    }
                                >
                                    {giveTick || DASH}
                                </a>
                            </div>
                            <div className={styles.perVend}>
                                <span>
                                    {ownership
                                        ? <>Ownership of {fieldText('give_tick', data, coin) ?? giveTick}</>
                                        : <>{amt(data.give_amount)} {fieldText('give_tick', data, coin) ?? giveTick} per purchase</>}
                                </span>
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
                        <span className={`${styles.chip} ${purchases > 0n ? styles.leftChip : ''}`.trim()}>
                            {purchases === null ? DASH : counted(purchases, 'purchase')} left
                        </span>
                        {paidInCoin(data) ? null : (
                            <span className={styles.chip}>
                                {checks.pending === null ? DASH : int(checks.pending)} pending
                            </span>
                        )}
                        <span className={styles.chip}>{sold === null ? DASH : amt(sold)} sold</span>
                        {paidInCoin(data) ? (
                            <span className={styles.waiting}>{COIN_WAITING_TEXT}</span>
                        ) : null}
                    </div>

                    <div className={styles.details}>
                        Opened block {fieldText('block_index', data, coin, int) ?? int(data.block_index)}
                        {' · owner '}
                        <a
                            href={
                                `/${encodeURIComponent(coin)}/address/`
                                + encodeURIComponent(data.source)
                            }
                        >
                            {data.source}
                        </a>
                        {' · earned '}
                        {earned === null ? DASH : `${amt(earned)} ${paymentCode(data)}`}
                    </div>
                    {leads
                        ? <OtherDispensers coin={coin} address={data.get_address} />
                        : null}
                    <Cautions texts={cautions} />
                </div>

                <Purchase
                    data={data}
                    judged={judged}
                    coin={coin}
                    sale={sale}
                    beyond={beyond}
                    payable={payable}
                    checks={checks}
                    leads={leads}
                    onRetry={retry}
                />
            </section>

            <aside className={styles.note}>
                <span>{openText(offers, leads || beyond)}</span>
                <LinkButtons>
                    {!leads && !beyond && data.get_address && (offers.count !== 0 || offers.held > 0 || offers.missing) ? (
                        <LinkButton primary icon={Store} href={shopPath(coin, data.get_address)}>
                            See everything for sale at this address
                        </LinkButton>
                    ) : null}
                    <LinkButton icon={ReceiptText} href={actionPath(coin, data.action_index)}>
                        View transaction
                    </LinkButton>
                </LinkButtons>
            </aside>
        </div>
    );
}
