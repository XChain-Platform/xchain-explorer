// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ActionDetails } from '../../actions/ActionDetails.jsx';
import { AddressHeader } from '../../pages/address/AddressHeader.jsx';
import { PublishedInfo } from '../../pages/token/PublishedInfo.jsx';
import { Stage } from '../../pages/token/Stage.jsx';
import { TokenHeader } from '../../pages/token/TokenHeader.jsx';
import {
    Guidance, LiveExample, Markup, Section,
} from '../kit.jsx';

export const order = 80;

export const sections = [
    { id: 'token-header', title: 'Token header' },
    { id: 'address-header', title: 'Address header' },
    { id: 'action-details', title: 'Action details' },
    { id: 'token-stage', title: 'Token Stage' },
    { id: 'published-info', title: 'Published info' },
];

const ADDRESS = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
const OWNER = 'tb1qg9f4x6z3ukn6jngd8hn5t5a4l7p0s2w8y3m6qk';
const TOKEN_MARK = [
    'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22',
    ' viewBox=%220 0 64 64%22%3E%3Ccircle cx=%2232%22 cy=%2232%22',
    ' r=%2230%22 fill=%22%231f6feb%22/%3E%3Cpath',
    ' d=%22M18 18l28 28m0-28L18 46%22 stroke=%22white%22',
    ' stroke-width=%228%22/%3E%3C/svg%3E',
].join('');

const network = {
    coin: {
        name: 'Bitcoin',
        price: { usd: '100000' },
    },
};

const token = {
    info: {
        coin: 'TBTC',
        tick: 'XCHAIN',
        owner: OWNER,
        decimals: 8,
    },
    supply: {
        current: '21000000',
        max: '21000000',
        decimals: 8,
    },
    locks: { max_supply: true },
    market: { price: '0.00001', floor: '0.000009' },
};

const market = {
    tick1: 'XCHAIN',
    tick2: 'BTC',
    tick1_24hr_volume: '150000',
};

const addressInfo = {
    balances: {
        confirmed: '1.2504',
        pending: '0.001',
        received: '4.7504',
    },
    estimated_value: { btc: '1.2514' },
    utxos: { confirmed: 12 },
    type: 'p2wpkh',
};

const historyFirst = {
    block_index: 163736,
    timestamp: 1796263200,
};

const actionSegments = [
    { text: 'Transferred 125 XCHAIN from ' },
    { address: OWNER },
    { text: ' to ' },
    { address: ADDRESS },
    { badge: 'confirmed' },
];

const published = {
    name: 'XChain',
    description: 'A fixture token published on XChain.',
    website: 'https://xchain.io',
    categories: [
        { type: 'network', data: 'infrastructure' },
        { type: 'format', data: 'interactive' },
    ],
    files: [
        { title: 'Token guide', name: 'guide.html', type: 'text/html' },
    ],
};

function TokenHeaderSection() {
    return (
        <Section
            id="token-header"
            title="Token header"
            tag="CANONICAL · TokenHeader"
            kicker="Lead a token detail page with its identity, supply, owner, chain, and market facts."
        >
            <Guidance
                what="The canonical identity card for one token."
                when="Use once at the top of a token detail page."
                whenNot="Do not use it for compact token values in tables or action sentences."
                sizing={(
                    <>
                        Measured page-title h1: <code>20px</code>. Default card padding:
                        {' '}<code>16px</code>. Card radius: <code>8px on every corner</code>.
                    </>
                )}
                variants="TIS name or tick title, live or no-trades market facts, locked or unlocked supply."
                doRule="Keep the eight fact labels in their canonical order and provide the resolved network."
                dontRule="Do not add actions, move decimals into the header, or fetch example data."
            />
            <Markup>{`<TokenHeader
    token={token}
    network={network}
    market={market}
    tis={{ name: 'XChain' }}
    imageUrl={tokenMark}
/>`}</Markup>
            <LiveExample label="TokenHeader fixture" minHeight={360}>
                <TokenHeader
                    token={token}
                    network={network}
                    market={market}
                    tis={{ name: 'XChain' }}
                    imageUrl={TOKEN_MARK}
                />
            </LiveExample>
        </Section>
    );
}

function AddressHeaderSection() {
    return (
        <Section
            id="address-header"
            title="Address header"
            tag="CANONICAL · AddressHeader"
            kicker="Pair a scannable address identity with balances and its latest activity."
        >
            <Guidance
                what="The canonical identity card for one chain address."
                when="Use once at the top of an address detail page."
                whenNot="Do not use it for linked address values in tables, lists, or action details."
                sizing={(
                    <>
                        Measured page-title h1: <code>20px</code>. Default card padding:
                        {' '}<code>16px</code>. Card radius: <code>8px on every corner</code>.
                    </>
                )}
                variants="Mainnet or testnet chain identity, with or without a latest activity row."
                doRule="Show the full address as the heading and preserve the two ordered fact columns."
                dontRule="Do not replace the QR code with an external image or hide a long address."
            />
            <Markup>{`<AddressHeader
    coin="TBTC"
    address={address}
    info={addressInfo}
    network={network}
    historyFirst={historyFirst}
/>`}</Markup>
            <LiveExample label="AddressHeader fixture" minHeight={430}>
                <AddressHeader
                    coin="TBTC"
                    address={ADDRESS}
                    info={addressInfo}
                    network={network}
                    historyFirst={historyFirst}
                />
            </LiveExample>
        </Section>
    );
}

function ActionDetailsSection() {
    return (
        <Section
            id="action-details"
            title="Action details"
            tag="CANONICAL · ActionDetails"
            kicker="Build a readable action sentence from typed, linkable segments."
        >
            <Guidance
                what="A single-line action sentence with links and status tags derived from segments."
                when="Use in action, transaction, and recent-activity rows."
                whenNot="Do not use it as a page heading or for unstructured prose."
                sizing={(
                    <>
                        Measured table text: <code>16px</code>. Measured badge gap:
                        {' '}<code>8px</code>; badge type: <code>14px / 700</code>.
                    </>
                )}
                variants="Text, amount, address, transaction, action index, and badge segments."
                doRule="Pass structured segments and the route coin so links stay on the right chain."
                dontRule="Do not assemble links with raw markup or allow the sentence to wrap."
            />
            <Markup>{`<ActionDetails
    coin="TBTC"
    segments={actionSegments}
/>`}</Markup>
            <LiveExample label="ActionDetails fixture" minHeight={120}>
                <ActionDetails coin="TBTC" segments={actionSegments} />
            </LiveExample>
        </Section>
    );
}

function TokenStageSection() {
    return (
        <Section
            id="token-stage"
            title="Token Stage"
            tag="CANONICAL · Stage"
            kicker="Present token-published media behind the Explorer's media preference and sandbox."
        >
            <Guidance
                what="The canonical card for a token's selected published media."
                when="Use in the token overview when the TIS declares media or interactive HTML."
                whenNot="Do not embed token media directly or bypass the locked-down content frame."
                sizing={(
                    <>
                        Measured content-title h2: <code>16px</code>. Default card padding:
                        {' '}<code>16px</code>. Card radius: <code>8px on every corner</code>.
                    </>
                )}
                variants="Interactive HTML, video, audio, image, thumbnails, media off, and empty art."
                doRule="Require an explicit load for interactive fixture content and retain the sandbox."
                dontRule="Do not auto-fetch a remote example or treat an unsafe URL as media."
            />
            <Markup>{`<Stage
    tis={{ html: '<main>Fixture token experience</main>' }}
    media="click"
    readText={readPublishedText}
/>`}</Markup>
            <LiveExample label="Stage fixture" minHeight={300}>
                <Stage
                    tis={{ html: '<main>Fixture token experience</main>' }}
                    media="click"
                    readText={async () => ''}
                />
            </LiveExample>
        </Section>
    );
}

function PublishedInfoSection() {
    return (
        <Section
            id="published-info"
            title="Published info"
            tag="CANONICAL · PublishedInfo"
            kicker="Show the descriptive and file metadata supplied by a token's TIS document."
        >
            <Guidance
                what="The canonical metadata card for a token's published description and resources."
                when="Use beside the Stage in the token overview."
                whenNot="Do not use it for protocol token facts that belong in the header or details tab."
                sizing={(
                    <>
                        Measured content-title h2: <code>16px</code>; content h3:
                        {' '}<code>18px</code>. Default card padding: <code>16px</code>.
                        Card radius: <code>8px on every corner</code>.
                    </>
                )}
                variants="Description, safe website, categories, files, and the empty metadata state."
                doRule="Preserve source order and display rejected website values as plain text."
                dontRule="Do not fetch metadata in the component example or turn unsafe values into links."
            />
            <Markup>{`<PublishedInfo
    tis={published}
    isFilePath={isPublishedFile}
/>`}</Markup>
            <LiveExample label="PublishedInfo fixture" minHeight={360}>
                <PublishedInfo tis={published} isFilePath={() => false} />
            </LiveExample>
        </Section>
    );
}

export default function EntitySection() {
    return (
        <>
            <TokenHeaderSection />
            <AddressHeaderSection />
            <ActionDetailsSection />
            <TokenStageSection />
            <PublishedInfoSection />
        </>
    );
}
