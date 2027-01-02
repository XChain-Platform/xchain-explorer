// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useMemo, useState } from 'react';
import { useTokenIcon } from '../../actions/tokenIcons.js';
import { apiClient } from '../../api/client.js';
import { COINS } from '../../api/networks.js';
import { PageState } from '../../shell/PageState.jsx';
import { rawFilePathRule } from '../../tis/dataRefs.js';
import { iconEntry } from '../../tis/iconEntry.js';
import { createMetadataReader, loadTis, readBoundedText } from '../../tis/loadTis.js';
import { safeUrl } from '../../tis/safeUrl.js';
import { tisEntries } from '../../tis/tisFields.js';
import { isLinkedDescription } from '../../tis/metadataUrl.js';
import { usePriceRound } from '../prices/priceRound.js';
import { DetailsTab } from './DetailsTab.jsx';
import { fileNameReader } from './fileName.js';
import { loadToken } from './loadToken.js';
import { OverviewTab } from './OverviewTab.jsx';
import { TokenHeader } from './TokenHeader.jsx';
import { TokenDataTabs } from './tokenTabs.js';
import styles from './token.module.css';

const INITIAL_STATE = Object.freeze({ loading: true, miss: false, data: null, error: null });

function filePath(client, coin, index) {
    const fileClient = typeof client.url === 'function' ? client : apiClient;
    return fileClient.url('fileRaw', { COIN: coin, INDEX: index });
}

async function loadPageData(client, coin, tick, providedTis, readMetadata) {
    const data = await loadToken(client, coin, tick);
    if (data.miss) return { ...data, tis: null };
    const description = data.token?.info?.description;
    let metadataAttempted = false;
    const metadataReader = readMetadata || createMetadataReader({ client });
    const published = providedTis !== undefined
        ? { tis: providedTis, state: providedTis === null ? 'none' : 'ok' }
        : await loadTis(description, {
            client,
            coin,
            tick,
            rawPath: (fileCoin, index) => filePath(client, fileCoin ?? coin, index),
            readMetadata: (request) => {
                metadataAttempted = true;
                return metadataReader(request);
            },
        });
    const linked = isLinkedDescription(description);
    const metadataFailed = linked && metadataAttempted
        && (published.state === 'error' || published.state === 'unverified');
    const plainDescription = published.tis == null && !linked
        && typeof description === 'string' && description.trim() !== ''
        ? description
        : null;
    return { ...data, tis: published.tis, plainDescription, metadataFailed };
}

function useTokenData(client, coin, tick, tis, readMetadata) {
    const [revision, setRevision] = useState(0);
    const [state, setState] = useState(INITIAL_STATE);
    useEffect(() => {
        let active = true;
        setState(INITIAL_STATE);
        loadPageData(client, coin, tick, tis, readMetadata).then(
            (data) => {
                if (active) setState({ loading: false, miss: data.miss, data, error: null });
            },
            (error) => {
                if (active) setState({ loading: false, miss: false, data: null, error });
            },
        );
        return () => { active = false; };
    }, [client, coin, readMetadata, revision, tick, tis]);
    return [state, () => setRevision((value) => value + 1)];
}

// The icon the server keeps. Only where it has none, the picture the info file names.
function useHeaderIcon(coin, tick, tis, isFilePath) {
    const { url, known } = useTokenIcon(coin, tick);
    const named = safeUrl(iconEntry(tisEntries(tis?.images))?.data, isFilePath);
    return known === 'none' || known === 'unknown' ? named || url : url;
}

async function readText(path) {
    const response = await globalThis.fetch(path, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`${path} returned ${response.status}`);
    return readBoundedText(response);
}

function TokenContent({ data, client, coin, tick, overview, readPublishedText }) {
    const rawPath = (fileCoin, index) => filePath(client, fileCoin, index);
    const isFilePath = rawFilePathRule(rawPath, COINS);
    const price = usePriceRound(data);
    const headerIcon = useHeaderIcon(coin, tick, data.tis, isFilePath);
    const tabsClient = useMemo(() => (
        typeof client.readCount === 'function'
            ? client
            : { ...client, readCount: async () => ({ total: 0, data: [] }) }
    ), [client]);
    const readFileName = useMemo(() => fileNameReader(client), [client]);
    const overviewPanel = overview ?? (
        <OverviewTab
            tis={data.tis}
            plainDescription={data.plainDescription}
            metadataFailed={data.metadataFailed}
            isFilePath={isFilePath}
            coin={coin}
            readText={readPublishedText}
        />
    );

    return (
        <>
            <TokenHeader
                token={data.token}
                network={data.network}
                priceRound={price.priceRound}
                priceLoading={price.priceLoading}
                market={data.market}
                tis={data.tis}
                imageUrl={headerIcon}
            />
            <div className={styles.tabs}>
                <TokenDataTabs
                    coin={coin}
                    tick={tick}
                    name={data.token?.info?.tick}
                    markets={data.marketsResponse ?? data.markets}
                    client={tabsClient}
                    overview={overviewPanel}
                    details={<DetailsTab token={data.token} coin={coin} readFileName={readFileName} />}
                />
            </div>
        </>
    );
}

export function TokenPage(props) {
    const {
        coin, id, tick = id, client = apiClient, tis,
        overview = null, readMetadata, readPublishedText = readText,
    } = props;
    const [state, retry] = useTokenData(client, coin, tick, tis, readMetadata);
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
                        overview={overview}
                        readPublishedText={readPublishedText}
                    />
                ) : null}
            </PageState>
        </main>
    );
}
