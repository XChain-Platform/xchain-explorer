// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useRef, useState } from 'react';

import { CHAIN_LABELS, NETWORK_LABELS } from '../../api/networks.js';
import { int } from '../../parts/format.js';
import { Tag } from '../../parts/Tag.jsx';
import styles from './checkpointHeader.module.css';

const DASH = '–';
const UNANCHORED_DETAIL = [
    'Unanchored. Signatures meet quorum against the hub-mirrored validator set,',
    'but neither that set nor the checkpoint is independently anchored here.',
].join(' ');

function present(value) {
    return value === null || value === undefined || value === '' ? DASH : String(value);
}

function utcDate(value) {
    if (value === null || value === undefined || value === '') return DASH;
    const milliseconds = typeof value === 'number' ? value * 1000 : Date.parse(value);
    if (!Number.isFinite(milliseconds)) return DASH;
    return new Date(milliseconds).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

function percentage(value, total) {
    const numerator = Number(value);
    const denominator = Number(total);
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
        return 0;
    }
    return Math.min(100, Math.max(0, (numerator / denominator) * 100));
}

function BlockLink({ blockIndex, coin }) {
    if (blockIndex === null || blockIndex === undefined || blockIndex === '') return DASH;
    return <a href={`/${coin}/block/${blockIndex}`}>{blockIndex}</a>;
}

export function CheckpointHeader({ data, coin, client, onVerify }) {
    const blockIndex = data.block_index;
    const onVerifyRef = useRef(onVerify);
    const [verification, setVerification] = useState({ loading: true, response: null });

    useEffect(() => {
        onVerifyRef.current = onVerify;
    }, [onVerify]);

    useEffect(() => {
        let active = true;
        setVerification({ loading: true, response: null });
        client.read('checkpointVerify', {
            COIN: coin,
            BLOCK_INDEX: blockIndex,
        }).then(
            (response) => {
                if (!active) return;
                setVerification({ loading: false, response });
                onVerifyRef.current?.(response);
            },
            () => {
                if (active) setVerification({ loading: false, response: null });
            },
        );
        return () => { active = false; };
    }, [blockIndex, client, coin]);

    const { loading, response } = verification;
    const verified = Boolean(response?.verified && response?.anchored === true
        && response?.verification_status === 'verified');
    const unanchored = Boolean(response?.quorum_verified
        && response?.verification_status === 'unanchored');
    const validators = Array.isArray(response?.validators) ? response.validators.length : null;
    const validSignatures = response?.valid_sigs ?? null;
    const quorum = response?.quorum ?? null;
    const final = response?.final;
    const anchored = response?.anchored;
    const chainName = CHAIN_LABELS[data.chain] ?? present(data.chain);
    const networkName = NETWORK_LABELS[data.network]
        ?? (data.network ? `${data.network[0].toUpperCase()}${data.network.slice(1)}` : DASH);
    const barStyle = {
        '--checkpoint-signed': `${percentage(validSignatures, validators)}%`,
        '--checkpoint-quorum': `${percentage(quorum, validators)}%`,
    };

    return (
        <section className={styles.card}>
            <div className={`${styles.seal} ${verified ? styles.verifiedSeal : ''}`} aria-hidden="true">
                {verified ? '✓' : DASH}
            </div>

            <div className={styles.summary}>
                <div className={styles.eyebrow}>STATE CHECKPOINT</div>
                <h1 className={styles.statement}>
                    XChain&apos;s validators agreed on the state of XChain at {chainName} block{' '}
                    <BlockLink blockIndex={blockIndex} coin={coin} />
                </h1>
                <div className={styles.statusLine}>
                    {verified ? <Tag ok>Verified</Tag> : null}
                    {unanchored ? (
                        <span
                            className="alert alert-warning"
                            role="status"
                            title={UNANCHORED_DETAIL}
                        >
                            Quorum met, not anchored
                        </span>
                    ) : null}
                    {!verified && !unanchored && !loading ? (
                        <span className={styles.failed}>Could not verify</span>
                    ) : null}
                    {verified ? (
                        <span className={styles.note}>signatures checked on load</span>
                    ) : null}
                </div>
            </div>

            <div className={styles.verificationPanel}>
                <div className={styles.barLabels}>
                    <span>{present(validSignatures)} of {present(validators)} validators signed</span>
                    <span>{present(quorum)} needed</span>
                </div>
                <div
                    className={styles.bar}
                    role="progressbar"
                    aria-valuemin="0"
                    aria-valuemax={validators ?? undefined}
                    aria-valuenow={validSignatures ?? undefined}
                    style={barStyle}
                >
                    <span className={styles.barFill} />
                    <span className={styles.quorumMarker} />
                </div>
            </div>

            <dl className={styles.facts}>
                <div>
                    <dt>Chain</dt>
                    <dd>{chainName} · {networkName}</dd>
                </div>
                <div>
                    <dt>Block</dt>
                    <dd><BlockLink blockIndex={blockIndex} coin={coin} /></dd>
                </div>
                <div>
                    <dt>Signed</dt>
                    <dd>{utcDate(data.created_at)}</dd>
                </div>
                <div>
                    <dt>Checkpoint</dt>
                    <dd>{data.checkpoint_seq === null || data.checkpoint_seq === undefined
                        ? DASH
                        : `#${data.checkpoint_seq}`}</dd>
                </div>
                <div>
                    <dt>Final</dt>
                    <dd>{final === true
                        ? <Tag ok>Yes</Tag>
                        : final === false ? <Tag>No</Tag> : DASH}</dd>
                </div>
                <div>
                    <dt>Anchored to Bitcoin</dt>
                    <dd>{anchored === true
                        ? <Tag ok>Yes</Tag>
                        : !loading && response ? <Tag>Not yet</Tag> : DASH}</dd>
                </div>
            </dl>
        </section>
    );
}
