// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { SegmentedControl } from '@xchain-wallet/core/ui/SegmentedControl.jsx';
import { NETWORK_LABELS, NETWORKS } from '../api/networks.js';
import { writeNetwork } from './networkMemory.js';
import styles from './shell.module.css';

const ITEMS = NETWORKS.map((id) => ({ id, label: NETWORK_LABELS[id] }));

function goTo(path) {
    window.history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
}

export function NetworkSwitch({
    network,
    storage = globalThis.localStorage,
    navigate = goTo,
}) {
    function changeNetwork(nextNetwork) {
        writeNetwork(storage, nextNetwork, NETWORKS);
        navigate(`/${nextNetwork}`);
    }

    return (
        <SegmentedControl
            aria-label="Network"
            className={styles.networkSwitch}
            items={ITEMS}
            value={network}
            onChange={changeNetwork}
        />
    );
}
