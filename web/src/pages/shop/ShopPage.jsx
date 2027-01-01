// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { MapPin } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { apiClient } from '../../api/client.js';
import { counted, dispenserPath, dispensersAt, missesSome, notForSaleText } from '../../dispenser/dispenser.js';
import { PaymentCheck, RetryButton } from '../../dispenser/PaymentCheck.jsx';
import { useCodeContent } from '../../dispenser/PaymentQr.jsx';
import { ROW_LIMIT } from '../../dispenser/useAddressDispensers.js';
import { FIRST_LOOK, useAddressOffers } from '../../dispenser/useAddressOffers.js';
import { usePaymentChecks } from '../../dispenser/usePaymentChecks.js';
import { chainField } from '../../parts/chainField.jsx';
import { LinkButton } from '../../parts/LinkButton.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { useUrlState } from '../../shell/urlState.js';
import { DispenserCard } from './DispenserCard.jsx';
import { machineRows } from './machineRows.js';
import { Overview } from './Overview.jsx';
import styles from './shop.module.css';

const HELD_SHOWN = 5;
const NONE_CHECKED_TEXT = `Only the oldest ${ROW_LIMIT} open dispensers of this address were checked. `
    + 'None of them takes payments here.';

function AddressButton({ coin, address, children }) {
    return (
        <LinkButton icon={MapPin} href={`/${coin}/address/${encodeURIComponent(address)}`}>
            {children}
        </LinkButton>
    );
}

// Heads an address that only owns dispensers, without anything to pay to.
function OwnerHeader({ coin, address, count, missing }) {
    const where = count === 1 ? 'another address' : 'other addresses';
    return (
        <section className={styles.headerCard} aria-labelledby="shop-address">
            <div className={styles.headerCopy}>
                <span className={styles.eyebrow}>Dispensers owned by this address</span>
                <h1 id="shop-address">{address}</h1>
                <SheetRows rows={[{ label: 'Blockchain', value: chainField(coin) }]} />
                <p>
                    {missing ? NONE_CHECKED_TEXT : 'No dispenser takes payments at this address.'}
                    {' '}It owns {missing ? 'at least ' : ''}{counted(count, 'open dispenser')} at {where}.
                </p>
            </div>
            <AddressButton coin={coin} address={address}>Address details</AddressButton>
        </section>
    );
}

// Names the whole address also where nothing can be paid.
function Where({ address }) {
    return (
        <div className={styles.where}>
            <span className={styles.eyebrow}>Address</span>
            <strong>{address}</strong>
        </div>
    );
}

function EmptyState({ coin, address, missing }) {
    return (
        <main className={styles.page}>
            <section className={styles.emptyState}>
                <h1>No open dispensers</h1>
                <Where address={address} />
                <p>
                    {missing
                        ? NONE_CHECKED_TEXT
                        : 'This address does not have any dispensers ready to sell.'}
                </p>
                <AddressButton coin={coin} address={address}>View address details</AddressButton>
            </section>
        </main>
    );
}

// Explains open dispensers that are not for sale, without anything to pay to.
function HeldState({ coin, address, machines, onRetry }) {
    const more = machines.length - HELD_SHOWN;
    return (
        <main className={styles.page}>
            <section className={`${styles.emptyState} ${styles.notice}`}>
                <h1>Not for sale</h1>
                <Where address={address} />
                {machines.slice(0, HELD_SHOWN).map((machine) => (
                    <p key={machine.action_index}>
                        <a href={dispenserPath(coin, machine.action_index)}>
                            Dispenser #{machine.action_index}
                        </a>
                        {': '}{notForSaleText(machine, coin)}
                    </p>
                ))}
                {more > 0 ? <p>{counted(more, 'more dispenser')} here cannot be bought from either.</p> : null}
                <div className={styles.emptyActions}>
                    <RetryButton onRetry={onRetry} />
                    <AddressButton coin={coin} address={address}>View address details</AddressButton>
                </div>
            </section>
        </main>
    );
}

// Shows nothing to pay to while the reads run or after one failed.
function CheckState({ coin, address, loading, onRetry }) {
    return (
        <main className={styles.page}>
            <section className={`${styles.emptyState} ${styles.notice}`}>
                <Where address={address} />
                <PaymentCheck
                    loading={loading}
                    subject="the dispensers at this address"
                    actionsClass={styles.emptyActions}
                    onRetry={onRetry}
                >
                    <AddressButton coin={coin} address={address}>View address details</AddressButton>
                </PaymentCheck>
            </section>
        </main>
    );
}

// Links dispensers paid at other addresses. Nobody checked a payment to them here, so a
// card names neither their price nor their address.
function Elsewhere({ coin, machines }) {
    return (
        <div className={styles.machineGrid}>
            {machines.map((machine) => (
                <DispenserCard
                    coin={coin}
                    machine={machine}
                    elsewhere
                    key={machine.action_index}
                />
            ))}
        </div>
    );
}

function OwnerShop({ coin, address, machines, missing }) {
    return (
        <main className={styles.page}>
            <OwnerHeader coin={coin} address={address} count={machines.length} missing={missing} />
            <Elsewhere coin={coin} machines={machines} />
        </main>
    );
}

// Explains an address where no open dispenser takes a payment: what it holds back, what it owns
// elsewhere, or that there is nothing.
function NoOffers({ client, coin, address, onOffers }) {
    const { loading, returning, body, retry } = usePaymentChecks(client, coin, address);
    const { here, elsewhere, heldHere, heldElsewhere } = dispensersAt(machineRows(body), coin, address);
    const opened = here.length > 0;

    // One opened since the page asked, so the page asks again what is accepted.
    useEffect(() => { if (opened) onOffers(); }, [onOffers, opened]);

    if (!body || returning || opened) {
        return <CheckState coin={coin} address={address} loading={loading || opened} onRetry={retry} />;
    }
    if (heldHere.length > 0) return <HeldState coin={coin} address={address} machines={heldHere} onRetry={retry} />;
    if (elsewhere.length > 0) {
        return <OwnerShop coin={coin} address={address} machines={elsewhere} missing={missesSome(body)} />;
    }
    if (heldElsewhere.length > 0) {
        return <HeldState coin={coin} address={address} machines={heldElsewhere} onRetry={retry} />;
    }
    return <EmptyState coin={coin} address={address} missing={missesSome(body)} />;
}

// A menu that closes goes one step back in the history, which must not open this page anew.
function stay() {}

function AddressShop({ coin, address, client }) {
    useUrlState(stay);
    const [look, setLook] = useState(FIRST_LOOK);
    const offers = useAddressOffers(client, coin, address, look);
    const onLook = useCallback((next) => setLook((last) => ({ ...last, ...next })), []);
    const { accepted, loading, retry } = offers;
    const memory = useRef(null);
    const choice = useCodeContent();

    if (!accepted) return <CheckState coin={coin} address={address} loading={loading} onRetry={retry} />;
    if (accepted.total === 0) {
        return <NoOffers client={client} coin={coin} address={address} onOffers={retry} />;
    }
    return (
        <Overview
            client={client}
            coin={coin}
            address={address}
            offers={offers}
            look={look}
            onLook={onLook}
            memory={memory}
            choice={choice}
            held={(machines, onRetry) => (machines.length > 0
                ? <HeldState coin={coin} address={address} machines={machines} onRetry={onRetry} />
                : <EmptyState coin={coin} address={address} missing={false} />
            )}
            waiting={(asking, onRetry) => (
                <CheckState coin={coin} address={address} loading={asking} onRetry={onRetry} />
            )}
        />
    );
}

export function ShopPage({ coin, id, address = id, client = apiClient }) {
    return <AddressShop key={JSON.stringify([coin, address])} coin={coin} address={address} client={client} />;
}
