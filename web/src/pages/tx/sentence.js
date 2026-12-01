// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

function address(value) {
    return { kind: 'address', value };
}

function text(value) {
    return { kind: 'text', value };
}

function strong(value) {
    return { kind: 'strong', value };
}

function amount(value) {
    return { kind: 'amount', amount: value.amount, tick: value.tick };
}

function sentParts(send) {
    return [amount(send), text(' to '), address(send.destination)];
}

function executeParts(primary) {
    const contract = primary.contractVersion
        ? `${primary.contractName} ${primary.contractVersion}`
        : primary.contractName;
    const parts = [
        address(primary.caller),
        text(' called '),
        strong(primary.method),
        text(' on '),
        strong(contract)
    ];

    if (!Array.isArray(primary.sends) || primary.sends.length === 0) {
        return parts;
    }

    parts.push(text(', which sent '));
    primary.sends.forEach((send, index) => {
        if (index > 0) {
            parts.push(text(index === primary.sends.length - 1 ? ' and ' : ', '));
        }
        parts.push(...sentParts(send));
    });

    return parts;
}

function genericParts(primary, action) {
    return [
        address(primary.source),
        text(' made a '),
        strong(action),
        text(' action')
    ];
}

export function sentenceParts(primary) {
    if (!primary || typeof primary !== 'object' || Object.keys(primary).length === 0) {
        return [];
    }

    const action = String(primary.action ?? '').toUpperCase();

    if (action === 'EXECUTE') {
        if (!primary.caller || !primary.method) {
            return genericParts(primary, action);
        }
        return executeParts(primary);
    }

    if (action === 'SEND') {
        return [
            address(primary.source),
            text(' sent '),
            amount(primary),
            text(' to '),
            address(primary.destination)
        ];
    }

    if (action === 'MINT') {
        return [address(primary.source), text(' minted '), amount(primary)];
    }

    if (action === 'ISSUE') {
        return [address(primary.source), text(' issued '), strong(primary.tick)];
    }

    return genericParts(primary, action);
}
