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

export const order = 11;
export const sections = [{ id: 'typography', title: 'Typography' }];

export const TYPE_SCALE = Object.freeze([
    { role: 'Page title', element: 'h1', size: '20px', weight: 700 },
    { role: 'Content title', element: 'h2', size: '16px', weight: 700 },
    { role: 'Subheading', element: 'h3', size: '18px', weight: 700 },
    { role: 'Body', element: 'p', size: '16px', weight: 400 },
    { role: 'Footer heading', element: 'h2', size: '14px', weight: 700 },
]);

function TypeScale() {
    return (
        <div
            data-foundation-preview="typography"
            style={{ display: 'grid', gap: 20, color: 'var(--xc-text)' }}
        >
            {TYPE_SCALE.map((sample) => {
                const Element = sample.element;
                return (
                    <div key={sample.role}>
                        <code style={{ color: 'var(--xc-text-muted)' }}>
                            {sample.role} · {sample.size} / {sample.weight}
                        </code>
                        <Element
                            style={{
                                margin: '4px 0 0',
                                fontSize: sample.size,
                                fontWeight: sample.weight,
                                lineHeight: 1.25,
                            }}
                        >
                            XChain Explorer
                        </Element>
                    </div>
                );
            })}
        </div>
    );
}

export default function TypographySection() {
    return (
        <Section
            id="typography"
            title="Typography"
            tag="CANONICAL · Explorer type scale"
            kicker="The measured roles used by page chrome, content, and the footer."
        >
            <Guidance
                what="Five type roles establish the Explorer hierarchy from page title through footer heading."
                when="Use the role that matches the content hierarchy, independent of the HTML level required around it."
                whenNot="Do not choose a role only because its visual size fits the available space."
                sizing="Measured values: page title 20px, content title 16px, content subheading 18px, body 16px, and footer heading 14px."
                variants="Titles and headings use weight 700; body copy uses weight 400."
                doRule="Keep the role, size, and weight consistent across page types."
                dontRule="Do not create an intermediate size or shrink a title to solve wrapping."
            />
            <Markup>{'<h1 style={{ fontSize: \'20px\', fontWeight: 700 }}>Page title</h1>'}</Markup>
            <LiveExample label="Explorer type scale" minHeight={280}>
                <TypeScale />
            </LiveExample>
        </Section>
    );
}
