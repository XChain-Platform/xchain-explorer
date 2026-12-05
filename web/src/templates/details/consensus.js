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
    addressCell,
    blockCell,
    numberCell,
    textCell,
    timeCell,
    viewCell,
} from '../../lists/cells.jsx';
import { amt, date, int } from '../../parts/format.js';

const DASH = '–';

const columns = (...definitions) => Object.freeze(definitions.map(Object.freeze));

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

function checkpointRows(rows) {
    return rows.map((row) => ({
        ...row,
        created_at: checkpointTimestamp(row.created_at),
    }));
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

function anchorHeader(anchor) {
    return {
        icon: Anchor,
        title: `Anchor ${int(anchor.action_index)}`,
        sub: 'Anchor',
        left: [
            { label: 'Action', value: value(anchor.action_index, int) },
            { label: 'Version', value: value(anchor.version, int) },
            { label: 'Status', value: value(anchor.status) },
            { label: 'Time', value: value(anchor.timestamp, date) },
        ],
        right: [
            { label: 'Chain', value: value(anchor.chain) },
            { label: 'Network', value: value(anchor.network) },
            { label: 'Transaction', value: value(anchor.tx_hash) },
            { label: 'Checkpoint Seq', value: value(anchor.checkpoint_seq, int) },
        ],
    };
}

function attestationHeader(attestation) {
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
            { label: 'Request Block', value: value(attestation.request_block_index, int) },
            { label: 'Response Block', value: value(attestation.response_block_index, int) },
            { label: 'Expires', value: value(attestation.expire_block_index, int) },
        ],
    };
}

function checkpointHeader(checkpoint) {
    const blockIndex = checkpoint.block_index;
    return {
        icon: CheckCircle2,
        title: `Checkpoint at Block ${int(blockIndex)}`,
        sub: 'State Checkpoint',
        actions: [createElement(CheckpointVerifyButton, {
            blockIndex,
            key: 'verify',
        })],
        left: [
            { label: 'Chain', value: value(checkpoint.chain) },
            { label: 'Network', value: value(checkpoint.network) },
            { label: 'Block', value: value(blockIndex, int) },
            { label: 'Checkpoint Seq', value: value(checkpoint.checkpoint_seq, int) },
            { label: 'Snapshot Block', value: value(checkpoint.snapshot_block, int) },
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

function validatorHeader(validator) {
    return {
        icon: ShieldCheck,
        title: `Validator ${value(validator.signing_pubkey)}`,
        sub: 'Validator',
        left: [
            { label: 'Signing Pubkey', value: value(validator.signing_pubkey) },
            { label: 'Staking Address', value: value(validator.source) },
            { label: 'Status', value: value(validator.status) },
            { label: 'Active Stake', value: value(validator.active_stake, amt) },
        ],
        right: [
            { label: 'STAKE Action', value: value(validator.stake_action_index, int) },
            { label: 'Activation Block', value: value(validator.activation_block, int) },
            { label: 'Deactivation Block', value: value(validator.deactivation_block, int) },
            { label: 'Recorded At Block', value: value(validator.block_index, int) },
        ],
    };
}

const configsList = [
    {
        type: 'anchor',
        endpoint: 'anchor',
        params: (query) => ({ QUERY: query }),
        header: anchorHeader,
        tabs: [{
            key: 'anchors',
            label: 'Anchors',
            icon: Anchor,
            endpoint: 'anchors',
            columns: columns(
                numberCell('Action', 'action_index'),
                blockCell('Block'),
                timeCell('Time'),
                textCell('Chain', 'chain'),
                textCell('Network', 'network'),
                numberCell('Version', 'version'),
                numberCell('Checkpoint Seq', 'checkpoint_seq'),
                blockCell('Snapshot Block', 'snapshot_block'),
                numberCell('Matches', 'match_count'),
                viewCell(),
            ),
        }],
    },
    {
        type: 'attestation',
        endpoint: 'attestation',
        params: (query) => ({ QUERY: query }),
        header: attestationHeader,
        tabs: [{
            key: 'attestations',
            label: 'Attestation Legs',
            icon: BadgeCheck,
            endpoint: 'attestations',
            columns: columns(
                numberCell('Action', 'action_index'),
                blockCell('Block'),
                timeCell('Time'),
                addressCell('Source', 'source'),
                numberCell('Version', 'version'),
                textCell('Provider', 'provider_id'),
                textCell('Request ID', 'request_id'),
                textCell('Recorded State', 'response_status'),
                textCell('Status', 'status'),
                viewCell(),
            ),
        }],
    },
    {
        type: 'checkpoint',
        endpoint: 'checkpoint',
        params: (query) => ({ QUERY: query }),
        header: checkpointHeader,
        tabs: [{
            key: 'checkpoints',
            label: 'Checkpoints',
            icon: CheckCircle2,
            endpoint: 'checkpoints',
            mapRows: checkpointRows,
            columns: columns(
                blockCell('Block'),
                timeCell('Time', 'created_at'),
                numberCell('Checkpoint Seq', 'checkpoint_seq'),
                blockCell('Snapshot Block', 'snapshot_block'),
                textCell('State Root', 'state_root'),
                textCell('Block Merkle Root', 'block_merkle_root'),
                numberCell('Signers', 'signer_count'),
            ),
        }],
    },
    {
        type: 'validator',
        endpoint: 'validator',
        params: (query) => ({ QUERY: query }),
        header: validatorHeader,
        tabs: [{
            key: 'capabilities',
            label: 'Capabilities',
            icon: ShieldCheck,
            endpoint: 'validatorCapabilities',
            columns: columns(
                timeCell('Updated', 'updated_at'),
                textCell('Signing Key', 'signing_pubkey'),
                textCell('Capability', 'capability'),
                textCell('Qualified', 'qualified'),
                textCell('Self-Test', 'self_test_ok'),
                textCell('Enabled', 'enabled'),
                blockCell('Qualified At', 'qualified_at_block'),
            ),
        }],
    },
];

export const configs = Object.freeze(configsList.map((config) => Object.freeze({
    ...config,
    tabs: Object.freeze(config.tabs.map((tab) => Object.freeze(tab))),
})));
