// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Store } from 'lucide-react';

import {
    coinForDollars,
    dispenserBadges,
    dispenserPath,
    fewLeft,
    fiatPriced,
    oraclePriced,
    paidInCoin,
    paymentCode,
    purchasesLeft,
    sellsOwnership,
} from '../../dispenser/dispenser.js';
import { amt } from '../../parts/format.js';
import { LinkButton } from '../../parts/LinkButton.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { TokenArt } from './TokenArt.jsx';
import styles from './shop.module.css';

function Badge({ text, title, tone = 'warning' }) {
    return <span title={title}><Tag tone={tone}>{text}</Tag></span>;
}

/** Shows what is special about a dispenser; `urgentOnly` leaves what can end its sale soon. */
export function DispenserBadges({ coin, machine, urgentOnly = false, children }) {
    const badges = machine ? dispenserBadges(machine, coin).filter(({ urgent }) => urgent || !urgentOnly) : [];
    if (badges.length === 0 && ![children].flat().some(Boolean)) return null;
    return (
        <span className={styles.badges}>
            {children}
            {badges.map(({ text, title }) => <Badge text={text} title={title} key={text} />)}
        </span>
    );
}

function PriceBadge({ machine }) {
    const currency = !machine.fiat_code || machine.fiat_code === 'USD' ? 'dollars' : machine.fiat_code;
    return (
        <Badge
            tone={null}
            text={`Price in ${currency}`}
            title={`Paid in ${paymentCode(machine)}. The exact rate counts at the moment of payment. Less may buy nothing.`}
        />
    );
}

function priceText(machine) {
    if (oraclePriced(machine)) return 'Set by an oracle';
    return fiatPriced(machine)
        ? `${machine.fiat_amount} ${machine.fiat_code ?? ''}`.trim()
        : `${machine.get_amount} ${paymentCode(machine)}`;
}

function stock(machine) {
    const left = purchasesLeft(machine) ?? 0n;
    const total = purchasesLeft({
        ...machine, state: { ...machine.state, give_remaining: machine.give_escrow },
    }) ?? left;
    const percent = total > 0n ? Number((left * 10000n) / total) / 100 : 0;
    return {
        left: left.toString(),
        total: total.toString(),
        percent: Math.min(100, Math.max(0, percent)),
    };
}

function Left({ machine, left }) {
    if (sellsOwnership(machine) || !fewLeft(machine)) return <span>{left} left</span>;
    return (
        <Badge
            text={`Only ${left} left`}
            title={paidInCoin(machine) ? 'Nearly sold out. Somebody else may be faster.' : 'Nearly sold out.'}
        />
    );
}

/**
 * Shows one dispenser. `onChoose` makes the whole card set the payment that reaches it.
 * `elsewhere` marks one paid at another address and `held` says why one is not for sale now:
 * neither shows a price.
 */
export function DispenserCard({
    coin, machine, dollars, selected = false, elsewhere = false, held = null, onChoose = null,
}) {
    const tick = machine.give_tick ?? machine.give_coin ?? '';
    const inventory = stock(machine);
    const priced = !elsewhere && !held;
    const about = !priced ? null : coinForDollars(machine, dollars);
    const gives = sellsOwnership(machine)
        ? `Ownership of ${tick}`
        : `${machine.give_amount} ${tick} per purchase`;
    const path = dispenserPath(coin, machine.action_index);

    // Leaves a click on a link or on the button to them.
    function chooseByCard(event) {
        if (!event.target.closest('a, button')) onChoose();
    }

    return (
        <article
            className={[styles.machineCard, selected && styles.selected, onChoose && styles.choosable]
                .filter(Boolean).join(' ')}
            aria-label={`Dispenser ${machine.action_index}`}
            onClick={onChoose ? chooseByCard : undefined}
        >
            <div className={styles.machineIdentity}>
                <TokenArt coin={coin} tick={machine.give_tick} className={styles.tokenArt} />
                <div className={styles.machineCopy}>
                    <a href={`/${coin}/token/${encodeURIComponent(tick)}`} title={tick}>{tick}</a>
                    <span className={styles.gives} title={gives}>{gives}</span>
                    <span>
                        {elsewhere
                            ? `Dispenser #${machine.action_index}`
                            : <a href={path}>Dispenser #{machine.action_index}</a>}
                    </span>
                </div>
            </div>
            <div className={styles.priceLine}>
                {priced ? <strong title={priceText(machine)}>{priceText(machine)}</strong> : null}
                {held ? <Badge tone={null} text="Not for sale now" title={held} /> : null}
                <Left machine={machine} left={inventory.left} />
            </div>
            {about ? <p className={styles.about}>about {amt(about)} {paymentCode(machine)} now</p> : null}
            <div className={styles.cardEnd}>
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
                {onChoose ? (
                    <button
                        className={styles.choose}
                        type="button"
                        aria-label={`Choose dispenser ${machine.action_index}`}
                        onClick={onChoose}
                    >
                        Choose this one
                    </button>
                ) : null}
                <DispenserBadges coin={coin} machine={machine}>
                    {priced && fiatPriced(machine) ? <PriceBadge machine={machine} /> : null}
                    {selected ? <Tag ok>In this payment</Tag> : null}
                </DispenserBadges>
                {elsewhere ? (
                    <LinkButton
                        primary
                        icon={Store}
                        href={path}
                        label={`View dispenser ${machine.action_index}`}
                    >
                        View dispenser
                    </LinkButton>
                ) : null}
            </div>
        </article>
    );
}
