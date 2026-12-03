// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Activity, Handshake, Settings2, Waypoints } from 'lucide-react';

import { textCell, timeCell } from '../../lists/cells.jsx';

function listColumn(definition) {
    return Object.freeze({
        label: definition.label,
        field: definition.key,
        format: (_value, row) => definition.render(row),
    });
}

const peerType = (row) => (Number(row.is_seed) === 1 ? 'Seed' : 'Peer');

const telemetryLocation = (row) => [row.country, row.region]
    .filter((value) => value !== null && value !== undefined && value !== '')
    .join(' / ');

export const configs = Object.freeze([
    Object.freeze({
        path: 'peers',
        endpoint: 'peers',
        icon: Waypoints,
        title: 'P2P Peers',
        columns: Object.freeze([
            listColumn(timeCell('Last Seen', 'last_seen_at')),
            listColumn(textCell('Address', 'addr')),
            listColumn(textCell('Validator', 'validator_id')),
            Object.freeze({ label: 'Type', field: peerType }),
        ]),
    }),
    Object.freeze({
        path: 'consensus_state',
        endpoint: 'consensusState',
        icon: Handshake,
        title: 'Consensus State',
        columns: Object.freeze([
            listColumn(timeCell('Updated', 'updated_at')),
            listColumn(textCell('Key', 'key_name')),
            listColumn(textCell('Value', 'value')),
        ]),
    }),
    Object.freeze({
        path: 'configs',
        endpoint: 'configs',
        icon: Settings2,
        title: 'Config Oracle',
        columns: Object.freeze([
            listColumn(timeCell('Updated', 'updated_at')),
            listColumn(textCell('Coin', 'coin')),
            listColumn(textCell('Network', 'network')),
            listColumn(textCell('Module', 'module')),
            listColumn(textCell('Parameter', 'param_name')),
            listColumn(textCell('Value', 'param_value')),
        ]),
    }),
    Object.freeze({
        path: 'telemetry_pings',
        endpoint: 'telemetryPings',
        icon: Activity,
        title: 'Node Telemetry',
        columns: Object.freeze([
            listColumn(timeCell('Time', 'created_at')),
            listColumn(textCell('Event', 'event')),
            listColumn(textCell('Node Version', 'node_version')),
            listColumn(textCell('Platform', 'os_platform')),
            listColumn(textCell('Arch', 'arch')),
            Object.freeze({ label: 'Location', field: telemetryLocation }),
        ]),
    }),
]);
