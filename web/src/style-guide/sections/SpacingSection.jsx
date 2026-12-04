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

export const order = 12;
export const sections = [{ id: 'spacing', title: 'Spacing & radii' }];

export const SPACING_STEPS = Object.freeze([
    { token: '--xc-space-1', value: 4 },
    { token: '--xc-space-2', value: 8 },
    { token: '--xc-space-3', value: 12 },
    { token: '--xc-space-4', value: 16 },
    { token: '--xc-space-5', value: 20 },
    { token: '--xc-space-6', value: 24 },
    { token: '--xc-space-8', value: 32 },
]);

function SpacingScale() {
    return (
        <div
            data-foundation-preview="spacing-radii"
            style={{ display: 'grid', gap: 16, color: 'var(--xc-text)' }}
        >
            <div style={{ display: 'grid', gap: 8 }}>
                {SPACING_STEPS.map((step) => (
                    <div
                        key={step.token}
                        data-spacing-token={step.token}
                        style={{
                            display: 'grid',
                            gridTemplateColumns: '130px 48px minmax(0, 1fr)',
                            gap: 8,
                            alignItems: 'center',
                        }}
                    >
                        <code>{step.token}</code>
                        <span>{step.value}px</span>
                        <span
                            aria-hidden="true"
                            style={{
                                display: 'block',
                                width: step.value,
                                height: step.value,
                                minWidth: step.value,
                                background: 'var(--xc-brand-blue)',
                            }}
                        />
                    </div>
                ))}
            </div>
            <div
                data-radius-token="--xc-radius-md"
                style={{ display: 'flex', gap: 12, alignItems: 'center' }}
            >
                <span
                    aria-hidden="true"
                    style={{
                        display: 'block',
                        width: 72,
                        height: 48,
                        border: '2px solid var(--xc-brand-blue)',
                        borderRadius: 8,
                        background: 'var(--xc-bg-muted)',
                    }}
                />
                <code>--xc-radius-md · 8px</code>
            </div>
        </div>
    );
}

export default function SpacingSection() {
    return (
        <Section
            id="spacing"
            title="Spacing & radii"
            tag="CANONICAL · 4px grid"
            kicker="Explorer spacing follows the shared 4px grid and uses an 8px standard corner."
        >
            <Guidance
                what="Seven spacing steps and the standard medium radius define Explorer layout rhythm."
                when="Use the smallest named step that preserves hierarchy and readable separation."
                whenNot="Do not introduce an off-grid gap or a one-off corner radius."
                sizing="Measured values include badge-gap = 8px, card padding = 8px, 12px, or 16px by role, and card-radius = 8px on every corner."
                variants="Spacing runs from 4px through 32px; the canonical Explorer radius shown here is 8px."
                doRule="Compose page rhythm from named spacing tokens."
                dontRule="Do not substitute arbitrary margins when a spacing step matches."
            />
            <Markup>{'<div style={{ gap: \'var(--xc-space-2)\', borderRadius: \'var(--xc-radius-md)\' }} />'}</Markup>
            <LiveExample label="Explorer spacing and radii" minHeight={260}>
                <SpacingScale />
            </LiveExample>
        </Section>
    );
}
