// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { AssetMark } from '@xchain-wallet/core/ui/AssetMark.jsx';
import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { TokenIcon, TokenPicture } from '../../actions/TokenIcon.jsx';
import { Amount } from '../../money/Amount.jsx';
import { ChainChip } from '../../parts/ChainChip.jsx';
import { EllipsisText } from '../../parts/EllipsisText.jsx';
import { Tag } from '../../parts/Tag.jsx';
import {
    Guidance, LiveExample, Markup, Section,
} from '../kit.jsx';

export const order = 60;

export const sections = Object.freeze([
    { id: 'amount', title: 'Amount' },
    { id: 'token-icon', title: 'Token icon' },
    { id: 'address-text', title: 'Address text' },
    { id: 'chain-chip', title: 'Chain chip' },
    { id: 'chain-badge', title: 'Chain badge' },
    { id: 'asset-mark', title: 'Asset mark' },
    { id: 'tag', title: 'Tag' },
    { id: 'ellipsis-text', title: 'Ellipsis text' },
]);

const ADDRESS = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';

const BITCOIN = Object.freeze({
    id: 'bitcoin-mainnet',
    coin: 'BTC',
    color: '#F7931A',
    displayName: 'Bitcoin',
});

const BITCOIN_TESTNET = Object.freeze({
    id: 'bitcoin-testnet',
    coin: 'TBTC',
    color: '#1A74A8',
    displayName: 'Bitcoin Testnet',
});

const rowStyle = {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 'var(--xc-space-3)',
};

const stackStyle = {
    display: 'grid',
    alignItems: 'start',
    gap: 'var(--xc-space-3)',
};

function AmountTokenValue({ amount, priceUsd = null }) {
    return (
        <span data-style-guide-component="amount" style={rowStyle}>
            <Amount amount={amount} priceUsd={priceUsd} />
            <a href="/TBTC/token/XCHAIN">
                <TokenIcon coin="TBTC" tick="XCHAIN" />
                XCHAIN
            </a>
        </span>
    );
}

function AmountSection() {
    return (
        <Section
            id="amount"
            title="Amount"
            tag="CANONICAL · Amount"
            kicker="A numeric value followed by one linked token identity."
        >
            <Guidance
                what={<>The explorer amount display, followed by a link containing the token icon and token name.</>}
                when={<>Use for token quantities in details, summaries and transaction values.</>}
                whenNot={<>Use a formatted integer for counts, block heights and indexes that are not asset quantities.</>}
                sizing={<>Inherit the surrounding value size. No amount-specific size was measured in <code>explorerRules.json</code>.</>}
                variants={<>Plain amount, amount with a USD estimate, and an optional unit when no separate token link is present.</>}
                doRule={<>Put the amount first, then one link containing both the icon and token name.</>}
                dontRule={<>Do not put the token before the amount or split its icon and name into separate links.</>}
            />
            <Markup>
{`<Amount amount={amount} />
<a href={tokenHref}>
    <TokenIcon coin={coin} tick={tick} />
    {tick}
</a>`}
            </Markup>
            <LiveExample label="Amount first, then linked token identity">
                <div style={stackStyle}>
                    <AmountTokenValue amount="1250.5" />
                    <AmountTokenValue amount="0.25" priceUsd="68000" />
                </div>
            </LiveExample>
        </Section>
    );
}

function TokenIconSection() {
    return (
        <Section
            id="token-icon"
            title="Token icon"
            tag="CANONICAL · TokenIcon"
            kicker="The compact token artwork used beside a linked token name."
        >
            <Guidance
                what={<>A decorative token image resolved from the fixture coin and ticker.</>}
                when={<>Use beside a token name in dense rows, search suggestions and action sentences.</>}
                whenNot={<>Use <code>AssetMark</code> when the value also needs an explicit chain overlay.</>}
                sizing={<>The image has 16px attributes and renders at <code>1em</code> with the surrounding text.</>}
                variants={<>The coin selects the chain and network while the ticker selects the token artwork.</>}
                doRule={<>Keep the icon and token name in the same link and in that order.</>}
                dontRule={<>Do not give the decorative icon a competing accessible name.</>}
            />
            <Markup>
{`<a href={tokenHref}>
    <TokenIcon coin="TBTC" tick="XCHAIN" />
    XCHAIN
</a>`}
            </Markup>
            <LiveExample label="Linked token icons">
                <div data-style-guide-component="token-icon" style={rowStyle}>
                    <a href="/TBTC/token/XCHAIN">
                        <TokenIcon coin="TBTC" tick="XCHAIN" />
                        XCHAIN
                    </a>
                    <a href="/BTC/token/XCHAIN">
                        <TokenIcon coin="BTC" tick="XCHAIN" />
                        XCHAIN on Bitcoin
                    </a>
                    <TokenPicture coin="TBTC" tick="XCHAIN" side={48} />
                </div>
            </LiveExample>
        </Section>
    );
}

function AddressTextSection() {
    return (
        <Section
            id="address-text"
            title="Address text"
            tag="CANONICAL · AddressText"
            kicker="Readable address text that preserves both identifying ends."
        >
            <Guidance
                what={<>Monospace address text that stays whole when it fits and cuts only its middle when needed.</>}
                when={<>Use for every non-editable blockchain address in a list, detail or summary.</>}
                whenNot={<>Use an input component when the address is editable.</>}
                sizing={<><code>sm</code> fits dense rows and <code>md</code> fits primary details; give fitted text a bounded block, flex or grid room.</>}
                variants={<>Fitted, highlighted, fixed six-and-six, and always whole with wrapping.</>}
                doRule={<>Keep the full address in the title, accessible name and copied value.</>}
                dontRule={<>Do not hand-truncate addresses or place fitted text in a shrink-to-content box.</>}
            />
            <Markup>
{`<AddressText address={address} />
<AddressText address={address} highlight />`}
            </Markup>
            <LiveExample label="Address text variants">
                <div data-style-guide-component="address-text" style={stackStyle}>
                    <AddressText address={ADDRESS} />
                    <AddressText address={ADDRESS} highlight />
                    <AddressText address={ADDRESS} fit={false} size="sm" />
                    <AddressText address={ADDRESS} truncate={false} />
                </div>
            </LiveExample>
        </Section>
    );
}

function ChainChipSection() {
    return (
        <Section
            id="chain-chip"
            title="Chain chip"
            tag="CANONICAL · ChainChip"
            kicker="The explorer wrapper for a compact, named chain identity."
        >
            <Guidance
                what={<>A chain badge that always shows a canonical or explicitly overridden label.</>}
                when={<>Use in explorer headers and metadata where the chain name must remain visible.</>}
                whenNot={<>Use the icon-only <code>ChainBadge</code> when space is intentionally dense.</>}
                sizing={<>The matching measured badge rules are an 8px icon-label gap and 14px / 700 type; use <code>sm</code> or <code>md</code>.</>}
                variants={<>Small or medium, with the descriptor name or a contextual label override.</>}
                doRule={<>Pass a complete fixture descriptor so icon, color and naming stay together.</>}
                dontRule={<>Do not rebuild the chain icon and label as unrelated elements.</>}
            />
            <Markup>
{`<ChainChip descriptor={descriptor} />
<ChainChip descriptor={descriptor} label="Bitcoin testnet" size="md" />`}
            </Markup>
            <LiveExample label="Named chain chips">
                <div data-style-guide-component="chain-chip" style={rowStyle}>
                    <ChainChip descriptor={BITCOIN} />
                    <ChainChip descriptor={BITCOIN_TESTNET} size="md" />
                    <ChainChip descriptor={BITCOIN_TESTNET} label="Testnet" />
                </div>
            </LiveExample>
        </Section>
    );
}

function ChainBadgeSection() {
    return (
        <Section
            id="chain-badge"
            title="Chain badge"
            tag="CANONICAL · ChainBadge"
            kicker="Compact chain identity for scanning and review contexts."
        >
            <Guidance
                what={<>A chain icon by default, optionally paired with the canonical display name.</>}
                when={<>Use where the chain is fixed and the user is reviewing or scanning data.</>}
                whenNot={<>Use <code>ChainChip</code> when explorer context requires the visible name, or a picker when the chain is editable.</>}
                sizing={<>The measured badge gap is 8px and measured badge type is 14px / 700; <code>sm</code> uses a 16px icon and <code>md</code> uses 24px.</>}
                variants={<>Small or medium, icon-only or named.</>}
                doRule={<>Use icon-only badges with their descriptor-provided accessible name.</>}
                dontRule={<>Do not replace the descriptor with ad hoc icon, color or name values.</>}
            />
            <Markup>
{`<ChainBadge descriptor={descriptor} size="sm" />
<ChainBadge descriptor={descriptor} size="md" showName />`}
            </Markup>
            <LiveExample label="Chain badge variants">
                <div data-style-guide-component="chain-badge" style={rowStyle}>
                    <ChainBadge descriptor={BITCOIN} size="sm" />
                    <ChainBadge descriptor={BITCOIN_TESTNET} size="md" />
                    <ChainBadge descriptor={BITCOIN_TESTNET} showName />
                </div>
            </LiveExample>
        </Section>
    );
}

function AssetMarkSection() {
    return (
        <Section
            id="asset-mark"
            title="Asset mark"
            tag="CANONICAL · AssetMark"
            kicker="Asset artwork with a chain overlay for non-native tokens."
        >
            <Guidance
                what={<>An asset image with a chain overlay, or a deterministic letter fallback when artwork is absent.</>}
                when={<>Use in asset rows and entity headers where ticker alone cannot distinguish networks.</>}
                whenNot={<>Use <code>TokenIcon</code> for a compact inline icon beside a linked token name.</>}
                sizing={<>The component is 40px with a 20px overlay, becoming 32px with a 16px overlay at phone width.</>}
                variants={<>Native chain mark, token artwork with overlay, token monogram fallback, and unknown-chain letter overlay.</>}
                doRule={<>Pass both chain id and ticker and let the component select its fallback.</>}
                dontRule={<>Do not hide the chain overlay on non-native tokens.</>}
            />
            <Markup>
{`<AssetMark chainId="bitcoin-mainnet" tick="BTC" isNative />
<AssetMark chainId="bitcoin-testnet" tick="XCHAIN" />`}
            </Markup>
            <LiveExample label="Native and token asset marks">
                <div data-style-guide-component="asset-mark" style={rowStyle}>
                    <AssetMark chainId="bitcoin-mainnet" tick="BTC" isNative />
                    <AssetMark chainId="bitcoin-testnet" tick="XCHAIN" />
                    <AssetMark chainId="unknown-network" tick="ABC" />
                </div>
            </LiveExample>
        </Section>
    );
}

function TagSection() {
    return (
        <Section
            id="tag"
            title="Tag"
            tag="CANONICAL · Tag"
            kicker="A compact status or metadata label with semantic tone variants."
        >
            <Guidance
                what={<>A short, non-interactive pill for status and metadata.</>}
                when={<>Use for validation state, action type, confirmations and similarly compact labels.</>}
                whenNot={<>Use a button or link when the value performs an action or navigation.</>}
                sizing={<>Tags use 1px block and 8px inline padding with compact type; no tag-specific size was measured in <code>explorerRules.json</code>.</>}
                variants={<>Neutral, success through <code>ok</code> or <code>tone="success"</code>, warning and danger.</>}
                doRule={<>Choose a semantic tone and keep the label brief.</>}
                dontRule={<>Do not rely on tone alone to communicate status or make a tag interactive.</>}
            />
            <Markup>
{`<Tag>Pending</Tag>
<Tag ok>Valid</Tag>
<Tag tone="warning">Expiring</Tag>
<Tag tone="danger">Failed</Tag>`}
            </Markup>
            <LiveExample label="Tag tones">
                <div data-style-guide-component="tag" style={rowStyle}>
                    <Tag>Pending</Tag>
                    <Tag ok>Valid</Tag>
                    <Tag tone="warning">Expiring</Tag>
                    <Tag tone="danger">Failed</Tag>
                </div>
            </LiveExample>
        </Section>
    );
}

function EllipsisTextSection() {
    return (
        <Section
            id="ellipsis-text"
            title="Ellipsis text"
            tag="CANONICAL · EllipsisText"
            kicker="Keep a standalone text value inside the available width."
        >
            <Guidance
                what="A single line of text with an ellipsis when its complete value cannot fit."
                when="Use for standalone token names, websites and published file metadata."
                whenNot="Let numbers and running descriptions wrap so their values remain visible."
                sizing="Inherit the surrounding type and constrain the available inline width."
                variants="Plain text, headings and links; empty values render nothing."
                doRule="Keep the full text and link target. Clipped text gains a keyboard stop and expands on focus; fitting text adds no stop."
                dontRule="Do not shorten the source value or apply ellipsis to a supply, balance, price or amount."
            />
            <Markup>{'<EllipsisText>{name}</EllipsisText>\n<EllipsisText as="a" href={website}>{website}</EllipsisText>'}</Markup>
            <LiveExample label="Standalone text containment">
                <div data-style-guide-component="ellipsis-text" style={{ ...stackStyle, maxInlineSize: '20ch' }}>
                    <EllipsisText>Short name</EllipsisText>
                    <EllipsisText>{'Published name '.repeat(12)}</EllipsisText>
                    <EllipsisText as="a" href="https://example.com/project">https://example.com/project</EllipsisText>
                </div>
            </LiveExample>
        </Section>
    );
}

export default function ValuesSection() {
    return (
        <>
            <AmountSection />
            <TokenIconSection />
            <AddressTextSection />
            <ChainChipSection />
            <ChainBadgeSection />
            <AssetMarkSection />
            <TagSection />
            <EllipsisTextSection />
        </>
    );
}
