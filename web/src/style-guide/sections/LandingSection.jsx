// Copyright © 2025–2026 Dankest, LLC
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Section } from '../kit.jsx';

export const order = 75;

export const sections = [
    { id: 'landing-parts', title: 'Landing parts' },
];

const modules = import.meta.glob('./landing/*.jsx', { eager: true });

export function sortDemos(loadedModules = modules) {
    return Object.values(loadedModules).sort((left, right) => (
        left.order - right.order || left.title.localeCompare(right.title)
    ));
}

export default function LandingSection({ demoModules = modules }) {
    const demos = sortDemos(demoModules);

    return (
        <Section
            id="landing-parts"
            title="Landing parts"
            tag="SHARED · parts/landing"
            kicker="Charts, tiles and cards the Start here pages share."
        >
            {demos.length > 0
                ? demos.map((demo) => <demo.default key={demo.title} />)
                : <p>No landing parts yet.</p>}
        </Section>
    );
}
