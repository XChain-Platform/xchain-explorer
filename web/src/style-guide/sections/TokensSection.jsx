// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    Guidance, LiveExample, Markup, Section,
} from '../kit.jsx';

export const order = 10;
export const sections = [{ id: 'design-tokens', title: 'Design tokens' }];

const same = (name, value, paint = false) => ({ name, light: value, dark: value, paint });
const themed = (name, light, dark, paint = true) => ({ name, light, dark, paint });

export const TOKEN_VALUES = Object.freeze([
    same('--xc-accent-primary', '#1A7BAC'),
    same('--xc-accent-primary-hover', '#156690'),
    themed('--xc-accent-text', '#156690', '#4AA8D8'),
    same('--xc-badge-icon-size-sm', '16px'),
    themed('--xc-bg-muted', '#F5F6F8', '#121824'),
    themed('--xc-border', '#818B9B', '#5F6D83'),
    themed('--xc-border-strong', '#818B9B', '#5F6D83'),
    same('--xc-brand-blue', '#0089D0', true),
    same('--xc-button-height', '32px'),
    same('--xc-button-hover-border', 'transparent', true),
    themed('--xc-card-bg', '#FFFFFF', '#1B2231'),
    themed('--xc-card-border', '1px solid #818B9B', '1px solid #5F6D83', false),
    same('--xc-card-radius', '8px'),
    themed('--xc-danger-bg', 'rgba(220, 38, 38, 0.10)', 'rgba(252, 165, 165, 0.14)'),
    themed('--xc-danger-fg', '#CC2020', '#F87171'),
    themed(
        '--xc-entity-sheet-line',
        'color-mix(in srgb, #818B9B 30%, transparent)',
        'color-mix(in srgb, #5F6D83 30%, transparent)',
    ),
    themed('--xc-focus-ring', '#0F172A', '#FFFFFF'),
    same(
        '--xc-font-mono',
        "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace",
    ),
    themed('--xc-hero-pill-down-bg', '#FEE2E2', 'rgba(248, 113, 113, 0.16)'),
    themed('--xc-hero-pill-down-text', '#991B1B', '#FCA5A5'),
    themed('--xc-hero-pill-up-bg', '#DCFCE7', 'rgba(74, 222, 128, 0.16)'),
    themed('--xc-hero-pill-up-text', '#14532D', '#4ADE80'),
    themed('--xc-hero-bg', '#EEF6FC', '#10213A'),
    themed('--xc-hero-border', '#9DB8D3', '#2B4566'),
    themed('--xc-hero-text', '#0F172A', '#E5EAF2'),
    themed('--xc-hero-text-muted', 'rgba(15, 23, 42, 0.75)', 'rgba(229, 234, 242, 0.85)'),
    same('--xc-icon-size', '22px'),
    themed('--xc-info', '#1A7BAC', '#4AA8D8'),
    themed('--xc-link', '#156690', '#4AA8D8'),
    same('--xc-on-accent', '#FFFFFF', true),
    same('--xc-outcome-2', '#7C3AED'),
    same('--xc-outcome-4', '#B45309'),
    same('--xc-outcome-unknown', '#5F7086'),
    same('--xc-radius-lg', '12px'),
    same('--xc-radius-md', '8px'),
    same('--xc-radius-pill', '9999px'),
    same('--xc-section-header-gap', '8px'),
    themed(
        '--xc-shadow-header-menu',
        '0 4px 12px rgba(15, 23, 42, 0.08)',
        '0 4px 12px rgba(0, 0, 0, 0.5)',
        false,
    ),
    same('--xc-space-1', '4px'),
    same('--xc-space-2', '8px'),
    same('--xc-space-3', '12px'),
    same('--xc-space-4', '16px'),
    same('--xc-space-5', '20px'),
    same('--xc-space-6', '24px'),
    same('--xc-space-8', '32px'),
    themed('--xc-success', '#146F34', '#4ADE80'),
    themed('--xc-success-bg', 'rgba(20, 111, 52, 0.10)', 'rgba(74, 222, 128, 0.14)'),
    themed('--xc-surface', '#FFFFFF', '#151B28'),
    themed('--xc-surface-raised', '#FFFFFF', '#1B2231'),
    same('--xc-table-cell-padding-block', '8px'),
    same('--xc-table-cell-padding-inline', '8px'),
    themed('--xc-table-row-divider', '1px solid #818B9B', '1px solid #5F6D83', false),
    themed('--xc-text', '#0F172A', '#E5EAF2'),
    same('--xc-text-2xl', '24px'),
    same('--xc-text-lg', '18px'),
    same('--xc-text-md', '16px'),
    themed('--xc-text-muted', '#5F7086', '#94A3B8'),
    same('--xc-text-sm', '14px'),
    same('--xc-text-xl', '20px'),
    same('--xc-text-xs', '12px'),
    same('--xc-type-body-size', '16px'),
    same('--xc-type-card-title-size', '16px'),
    same('--xc-type-card-title-weight', '600'),
    themed('--xc-warning', '#A8500A', '#F59E0B'),
    themed('--xc-warning-bg', 'rgba(217, 119, 6, 0.10)', 'rgba(252, 211, 77, 0.14)'),
    themed('--xc-warning-text', '#6E520A', '#FCD34D'),
]);

const catalogStyle = {
    display: 'grid',
    gap: 8,
    minWidth: 0,
};

const rowStyle = {
    display: 'grid',
    gridTemplateColumns: 'minmax(110px, 0.8fr) repeat(2, minmax(120px, 1fr))',
    gap: 8,
    alignItems: 'stretch',
};

const nameStyle = {
    alignSelf: 'center',
    overflowWrap: 'anywhere',
};

function TokenValue({ mode, token }) {
    const value = token[mode];
    const dark = mode === 'dark';
    return (
        <div
            data-token-mode={mode}
            style={{
                display: 'grid',
                gridTemplateColumns: '28px minmax(0, 1fr)',
                gap: 8,
                alignItems: 'center',
                minWidth: 0,
                padding: 8,
                border: `1px solid ${dark ? '#5F6D83' : '#818B9B'}`,
                borderRadius: 8,
                background: dark ? '#0B0F17' : '#FFFFFF',
                color: dark ? '#E5EAF2' : '#0F172A',
            }}
        >
            <span
                aria-hidden="true"
                style={{
                    display: 'block',
                    width: 28,
                    height: 28,
                    boxSizing: 'border-box',
                    border: token.paint ? '1px solid currentColor' : `4px solid ${dark ? '#4AA8D8' : '#156690'}`,
                    borderRadius: token.name.includes('radius') ? 8 : 2,
                    background: token.paint ? value : 'transparent',
                    boxShadow: token.name.includes('shadow') ? value : 'none',
                }}
            />
            <span style={{ minWidth: 0 }}>
                <strong style={{ display: 'block', textTransform: 'capitalize' }}>{mode}</strong>
                <code style={{ overflowWrap: 'anywhere' }}>{value}</code>
            </span>
        </div>
    );
}

function TokenCatalog() {
    return (
        <div data-foundation-preview="design-tokens" style={catalogStyle}>
            {TOKEN_VALUES.map((token) => (
                <div key={token.name} data-token-name={token.name} style={rowStyle}>
                    <code style={nameStyle}>{token.name}</code>
                    <TokenValue mode="light" token={token} />
                    <TokenValue mode="dark" token={token} />
                </div>
            ))}
        </div>
    );
}

export default function TokensSection() {
    return (
        <Section
            id="design-tokens"
            title="Design tokens"
            tag="CANONICAL · Explorer tokens"
            kicker="Every XChain token referenced by Explorer source, with the resolved XChain light and dark value."
        >
            <Guidance
                what="The color, type, spacing, radius, border, shadow, and local component variables used by the Explorer."
                when="Use a token whenever an Explorer surface already expresses that design decision."
                whenNot="Do not add a near-duplicate literal or borrow a token whose semantic role is different."
                sizing="Measured values include container-font-size = 16px, card-radius = 8px on every corner, and badge-gap = 8px."
                variants="Light and dark values are shown together; geometry stays constant unless both values differ here."
                doRule="Choose the token by role and verify both theme values."
                dontRule="Do not fetch theme data or hard-code a mode-specific value in a component."
            />
            <Markup>{'<div style={{ color: \'var(--xc-text)\', padding: \'var(--xc-space-4)\' }} />'}</Markup>
            <LiveExample label="Explorer design tokens" minHeight={320}>
                <TokenCatalog />
            </LiveExample>
        </Section>
    );
}
