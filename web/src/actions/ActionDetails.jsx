// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Fragment } from 'react';
import { addressPage, contractHref } from '../lists/addressHref.js';
import { isTokenName } from '../links/fieldLinks.js';
import { Tag } from '../parts/Tag.jsx';
import { amt, int } from '../parts/format.js';
import { TokenIcon } from './TokenIcon.jsx';
import { useFitSentence } from './useFitSentence.js';
import styles from './actionDetails.module.css';

function has(segment, key) {
    return segment != null
        && typeof segment === 'object'
        && Object.prototype.hasOwnProperty.call(segment, key);
}

function amountText(amount, tick) {
    if (amount == null || amount === '') return String(tick ?? '');
    if (tick == null || tick === '') return amt(amount);
    return `${amt(amount)} ${tick}`;
}

function segmentText(segment) {
    if (has(segment, 'text')) return String(segment.text ?? '');
    if (has(segment, 'amount')) return amountText(segment.amount, segment.tick);
    if (has(segment, 'address')) return String(segment.address ?? '');
    if (has(segment, 'tx')) return String(segment.tx ?? '');
    if (has(segment, 'action_index')) return String(segment.action_index ?? '');
    if (has(segment, 'contract')) return String(segment.contract ?? '');
    if (has(segment, 'block')) return String(segment.block ?? '') === '' ? '' : int(segment.block);
    if (has(segment, 'badge')) return String(segment.badge ?? '');
    return '';
}

function needsBadgeGap(segments, index) {
    if (index === 0 || !has(segments[index], 'badge')) return false;
    return !/\s$/.test(segmentText(segments[index - 1]));
}

function detailText(segments) {
    return segments.map((segment, index) => (
        `${needsBadgeGap(segments, index) ? ' ' : ''}${segmentText(segment)}`
    )).join('');
}

function renderSegment(segment, coin, key, badgeGap) {
    const page = segment?.coin === undefined ? coin : segment.coin;
    if (has(segment, 'text')) return segmentText(segment);
    if (has(segment, 'amount')) {
        const text = segmentText(segment);
        if (segment.tick == null || segment.tick === '') return text;
        const amount = amountText(segment.amount, null);
        return (
            <Fragment key={key}>
                {amount === '' ? null : `${amount} `}
                {page && isTokenName(segment.tick, page) ? (
                    <a href={`/${page}/token/${encodeURIComponent(segment.tick)}`}>
                        <TokenIcon coin={page} tick={segment.tick} />
                        {segment.tick}
                    </a>
                ) : segment.tick}
            </Fragment>
        );
    }
    if (has(segment, 'address')) {
        const address = segmentText(segment);
        const href = page ? addressPage(address, page) : null;
        if (!href) return address;
        return (
            <a
                aria-label={address}
                data-fit-address=""
                key={key}
                href={href}
                title={address}
            >
                {address}
            </a>
        );
    }
    if (has(segment, 'tx')) {
        const tx = segmentText(segment);
        if (!page) return tx;
        return <a key={key} href={`/${page}/tx/${encodeURIComponent(tx)}`}>{tx}</a>;
    }
    if (has(segment, 'action_index')) {
        const index = segmentText(segment);
        if (index === '') return null;
        if (!page) return index;
        return <a key={key} href={`/${page}/action/${encodeURIComponent(index)}`}>{index}</a>;
    }
    if (has(segment, 'contract')) {
        const index = segmentText(segment);
        if (index === '' || !page) return index;
        return <a key={key} href={contractHref(index, page)}>{index}</a>;
    }
    if (has(segment, 'block')) {
        const block = segmentText(segment);
        if (block === '' || !page) return block;
        return <a key={key} href={`/${page}/block/${encodeURIComponent(segment.block)}`}>{block}</a>;
    }
    if (has(segment, 'badge')) {
        return (
            <Fragment key={key}>
                {badgeGap ? ' ' : null}
                <Tag>{segmentText(segment)}</Tag>
            </Fragment>
        );
    }
    return null;
}

export function ActionDetails({ segments, coin, fitManaged = false, sentenceRef = null }) {
    const ownSentenceRef = useFitSentence({ disabled: fitManaged || sentenceRef !== null });

    if (!Array.isArray(segments)) return null;

    const title = detailText(segments);
    return (
        <span
            className={styles.line}
            data-fit-sentence=""
            ref={sentenceRef ?? ownSentenceRef}
            title={title}
        >
            {segments.map((segment, index) => (
                renderSegment(segment, coin, index, needsBadgeGap(segments, index))
            ))}
        </span>
    );
}
