// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createElement, useState } from 'react';
import {
    Anchor,
    BadgeCheck,
    CheckCircle2,
    ShieldCheck,
} from 'lucide-react';

import { apiClient } from '../../api/client.js';
import {
    fingerprintsTab,
    signaturesTab,
} from '../../pages/checkpoint/checkpointTabs.jsx';
import { nearbyCheckpointsTab } from '../../pages/checkpoint/nearbyCheckpointsTab.js';
import { fieldText } from '../../links/FieldLink.jsx';
import { amt, date, int } from '../../parts/format.js';
import { AnchorDetailHeader } from './AnchorArchiveCard.jsx';
import { CheckpointHeader } from './CheckpointHeader.jsx';

const DASH = '–';

const linked = (name, record, coin, words) => fieldText(name, record, coin, words) ?? DASH;

function value(value, format = String) {
    return value === null || value === undefined || value === '' ? DASH : format(value);
}

function checkpointTimestamp(createdAt) {
    const seconds = Number(createdAt);
    if (createdAt !== null && createdAt !== undefined && createdAt !== ''
        && Number.isFinite(seconds)) {
        return Math.floor(seconds);
    }
    const milliseconds = Date.parse(createdAt);
    return Number.isNaN(milliseconds) ? null : Math.floor(milliseconds / 1000);
}

function routeCoin() {
    if (typeof window === 'undefined') return null;
    const encoded = window.location.pathname.split('/').filter(Boolean)[0];
    if (!encoded) return null;
    try {
        return decodeURIComponent(encoded).toUpperCase();
    } catch {
        return null;
    }
}

function checkpointVerifyNotice(response) {
    if (response?.verified && response?.anchored === true
        && response?.verification_status === 'verified') {
        return { alertClass: 'alert alert-success', message: 'Signatures meet quorum.' };
    }
    if (response?.quorum_verified && response?.verification_status === 'unanchored') {
        // Keeps the pill short: it does not wrap, so the explanation goes in the tooltip.
        return {
            alertClass: 'alert alert-warning',
            message: 'Quorum met, not anchored',
            detail: 'Unanchored. Signatures meet quorum against the hub-mirrored validator set, but neither that set nor the checkpoint is independently anchored here.',
        };
    }
    return {
        alertClass: 'alert alert-warning',
        message: 'Signatures did not meet quorum.',
    };
}

export function CheckpointVerifyButton({
    blockIndex,
    client = apiClient,
    coin = routeCoin(),
}) {
    const [notice, setNotice] = useState(null);
    const [loading, setLoading] = useState(false);

    async function verify() {
        setLoading(true);
        setNotice(null);
        try {
            const response = await client.read('checkpointVerify', {
                COIN: coin,
                BLOCK_INDEX: blockIndex,
            });
            setNotice(checkpointVerifyNotice(response));
        } catch (error) {
            setNotice({
                alertClass: 'alert alert-warning',
                message: error?.body?.error ?? error?.message ?? 'Verification failed.',
            });
        } finally {
            setLoading(false);
        }
    }

    return createElement(
        'span',
        null,
        createElement(
            'button',
            {
                disabled: loading || !coin || blockIndex === null || blockIndex === undefined,
                onClick: verify,
                type: 'button',
            },
            loading ? 'Verifying...' : 'Verify Signatures',
        ),
        notice ? createElement('output', {
            className: notice.alertClass,
            role: 'status',
            title: notice.detail,
        }, notice.message) : null,
    );
}

function anchorHeader(anchor, coin) {
    return {
        icon: Anchor,
        title: `Anchor ${int(anchor.action_index)}`,
        sub: 'Anchor',
        left: [
            { label: 'Action', value: linked('action_index', anchor, coin, int) },
            { label: 'Version', value: value(anchor.version, int) },
            { label: 'Status', value: value(anchor.status) },
            { label: 'Time', value: value(anchor.timestamp, date) },
        ],
        right: [
            { label: 'Chain', value: value(anchor.chain) },
            { label: 'Network', value: value(anchor.network) },
            { label: 'Transaction', value: linked('tx_hash', anchor, coin) },
            { label: 'Checkpoint Seq', value: value(anchor.checkpoint_seq, int) },
        ],
    };
}

function AnchorHeader(props) {
    return createElement(AnchorDetailHeader, {
        ...props,
        model: anchorHeader(props.data, props.coin),
    });
}

function attestationHeader(attestation, coin) {
    return {
        icon: BadgeCheck,
        title: `Attestation ${value(attestation.request_id)}`,
        sub: 'Attestation',
        left: [
            { label: 'Request ID', value: value(attestation.request_id) },
            { label: 'Provider', value: value(attestation.provider_id) },
            { label: 'Status', value: value(attestation.response_status ?? attestation.status) },
        ],
        right: [
            { label: 'Request Block', value: linked('request_block_index', attestation, coin, int) },
            { label: 'Response Block', value: linked('response_block_index', attestation, coin, int) },
            { label: 'Expires', value: linked('expire_block_index', attestation, coin, int) },
        ],
    };
}

function checkpointHeader(checkpoint, coin) {
    const blockIndex = checkpoint.block_index;
    return {
        icon: CheckCircle2,
        title: `Checkpoint at Block ${int(blockIndex)}`,
        sub: 'State Checkpoint',
        left: [
            { label: 'Chain', value: value(checkpoint.chain) },
            { label: 'Network', value: value(checkpoint.network) },
            { label: 'Block', value: linked('block_index', checkpoint, coin, int) },
            { label: 'Checkpoint Seq', value: value(checkpoint.checkpoint_seq, int) },
            { label: 'Snapshot Block', value: linked('snapshot_block', checkpoint, coin, int) },
            { label: 'Created', value: value(checkpointTimestamp(checkpoint.created_at), date) },
        ],
        right: [
            { label: 'State Root', value: value(checkpoint.state_root) },
            { label: 'Block Merkle Root', value: value(checkpoint.block_merkle_root) },
            { label: 'Ledger Hash', value: value(checkpoint.ledger_hash) },
            { label: 'Actions Hash', value: value(checkpoint.actions_hash) },
            { label: 'Contract Hash', value: value(checkpoint.contract_hash) },
        ],
    };
}

function validatorHeader(validator, coin) {
    return {
        icon: ShieldCheck,
        title: `Validator ${value(validator.signing_pubkey)}`,
        sub: 'Validator',
        left: [
            { label: 'Signing Pubkey', value: value(validator.signing_pubkey) },
            { label: 'Staking Address', value: linked('source', validator, coin) },
            { label: 'Status', value: value(validator.status) },
            { label: 'Active Stake', value: value(validator.active_stake, amt) },
        ],
        right: [
            { label: 'STAKE Action', value: linked('stake_action_index', validator, coin, int) },
            { label: 'Activation Block', value: linked('activation_block', validator, coin, int) },
            { label: 'Deactivation Block', value: linked('deactivation_block', validator, coin, int) },
            { label: 'Recorded At Block', value: linked('block_index', validator, coin, int) },
        ],
    };
}

const checkpointTab = Object.freeze({
    ...nearbyCheckpointsTab,
    params: ({ COIN }) => ({ COIN }),
});

const configsList = [
    {
        type: 'anchor',
        endpoint: 'anchor',
        params: (query) => ({ QUERY: query }),
        header: anchorHeader,
        headerComponent: AnchorHeader,
        tabs: [],
    },
    {
        type: 'attestation',
        endpoint: 'attestation',
        params: (query) => ({ QUERY: query }),
        header: attestationHeader,
        tabs: [],
    },
    {
        type: 'checkpoint',
        endpoint: 'checkpoint',
        params: (query) => ({ QUERY: query }),
        header: checkpointHeader,
        headerComponent: CheckpointHeader,
        tabs: [checkpointTab],
        localTabs: [signaturesTab, fingerprintsTab],
        tabOrder: ['signatures', 'checkpoints', 'fingerprints'],
        defaultTab: (record, verify) => (
            Array.isArray(verify?.validators) ? 'signatures' : 'checkpoints'
        ),
    },
    {
        type: 'validator',
        endpoint: 'validator',
        params: (query) => ({ QUERY: query }),
        header: validatorHeader,
        tabs: [],
    },
];

export const configs = Object.freeze(configsList.map((config) => Object.freeze({
    ...config,
    tabs: Object.freeze(config.tabs.map((tab) => Object.freeze(tab))),
    ...(config.localTabs ? {
        localTabs: Object.freeze(config.localTabs.map((tab) => Object.freeze(tab))),
    } : {}),
    ...(config.tabOrder ? { tabOrder: Object.freeze(config.tabOrder) } : {}),
})));
