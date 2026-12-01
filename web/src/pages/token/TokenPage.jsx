// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useState } from 'react';
import { apiClient } from '../../api/client.js';
import { baseOf, networkOf } from '../../api/networks.js';
import { Panel } from '../../parts/Panel.jsx';
import { TabBar } from '../../parts/TabBar.jsx';
import { PageState } from '../../shell/PageState.jsx';
import { DetailsTab } from './DetailsTab.jsx';
import { loadToken } from './loadToken.js';
import { TokenHeader } from './TokenHeader.jsx';
import { TOKEN_TABS } from './tokenTabs.js';
import styles from './token.module.css';

const INITIAL_STATE = Object.freeze({ loading: true, miss: false, data: null, error: null });
const TOKEN_TAB_ITEMS = Object.freeze([...TOKEN_TABS.visible, ...TOKEN_TABS.more]);

function useTokenData(client, coin, tick) {
    const [revision, setRevision] = useState(0);
    const [state, setState] = useState(INITIAL_STATE);
    useEffect(() => {
        let active = true;
        setState(INITIAL_STATE);
        loadToken(client, coin, tick).then(
            (data) => {
                if (active) setState({ loading: false, miss: data.miss, data, error: null });
            },
            (error) => {
                if (active) setState({ loading: false, miss: false, data: null, error });
            },
        );
        return () => { active = false; };
    }, [client, coin, revision, tick]);
    return [state, () => setRevision((value) => value + 1)];
}

function iconUrl(client, coin, tick) {
    const iconClient = typeof client.url === 'function' ? client : apiClient;
    return iconClient.url('icon', {
        BASE: baseOf(coin),
        network: networkOf(coin),
        tick,
    });
}

function TokenContent({ data, client, coin, tick, tis, overview, renderTab }) {
    const [selected, setSelected] = useState('overview');
    let panel = overview ?? <Panel id="token-panel" headLeft="Creator overview" />;
    if (selected === 'details') {
        panel = <DetailsTab token={data.token} />;
    } else if (selected !== 'overview' && renderTab) {
        panel = renderTab(selected, data);
    }

    return (
        <>
            <TokenHeader
                token={data.token}
                network={data.network}
                market={data.market}
                tis={tis}
                imageUrl={tis?.iconUrl || iconUrl(client, coin, tick)}
            />
            <div className={styles.tabs}>
                <TabBar
                    items={TOKEN_TAB_ITEMS}
                    value={selected}
                    onChange={setSelected}
                    visible={TOKEN_TABS.visible.length}
                    id="token-tabs"
                    panelId="token-panel"
                />
                {panel}
            </div>
        </>
    );
}

export function TokenPage(props) {
    const {
        coin, id, tick = id, client = apiClient, tis = null,
        overview = null, renderTab = null,
    } = props;
    const [state, retry] = useTokenData(client, coin, tick);
    return (
        <main className={styles.page}>
            <PageState
                loading={state.loading}
                notFound={state.miss}
                error={state.error}
                onRetry={retry}
            >
                {state.data ? (
                    <TokenContent
                        data={state.data}
                        client={client}
                        coin={coin}
                        tick={tick}
                        tis={tis}
                        overview={overview}
                        renderTab={renderTab}
                    />
                ) : null}
            </PageState>
        </main>
    );
}
