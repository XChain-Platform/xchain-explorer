// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Select } from '@xchain-wallet/core/ui/Select.jsx';
import { HeaderLine } from '../parts/HeaderLine.jsx';
import {
    VIEWS, ViewContext, useViewState,
} from './frames.jsx';
import styles from './styleGuide.module.css';

const modules = import.meta.glob('./sections/*.jsx', { eager: true });

export function styleGuideGroups(loadedModules = modules) {
    return Object.entries(loadedModules)
        .map(([path, module]) => ({ ...module, path }))
        .sort((left, right) => left.order - right.order);
}

export function StyleGuidePage({ sectionModules = modules }) {
    const [view, setView] = useViewState();
    const groups = styleGuideGroups(sectionModules);
    const sections = groups.flatMap((group) => group.sections);
    const jumpOptions = [
        { value: '', label: 'Jump to…' },
        ...sections.map(({ id, title }) => ({ value: id, label: title })),
    ];

    const jumpToSection = (event) => {
        if (event.target.value) window.location.hash = event.target.value;
    };

    return (
        <ViewContext.Provider value={view}>
            <main className={styles.page}>
                <HeaderLine title="Style guide" sub="XChain Explorer" />
                <p className={styles.lead}>
                    The component catalogue for Explorer pages, templates, shell elements,
                    data displays, and shared interface states. Reuse these patterns before
                    introducing new markup or styling.
                </p>
                <div className={styles.readingNote}>
                    <strong>How to read each section:</strong> start with the guidance for
                    when and how to use the component, copy the canonical JSX, then inspect
                    the live example at the preview width selected below. Page templates show
                    all three widths side by side.
                </div>
                <div className={styles.toolbar}>
                    <div className={styles.viewSwitch} role="group" aria-label="Preview width">
                        {Object.values(VIEWS).map((option) => (
                            <button
                                key={option.id}
                                type="button"
                                aria-pressed={view === option.id}
                                onClick={() => setView(option.id)}
                            >
                                {option.label}
                                {' '}
                                <span className={styles.viewWidth}>{option.width}px</span>
                            </button>
                        ))}
                    </div>
                    <div className={styles.jump}>
                        <span>Section</span>
                        <Select
                            aria-label="Jump to section"
                            size="sm"
                            options={jumpOptions}
                            value=""
                            onChange={jumpToSection}
                        />
                    </div>
                </div>
                <nav className={styles.index} aria-label="Style guide sections">
                    {sections.map((section, index) => (
                        <span key={section.id}>
                            <a href={`#${section.id}`}>{section.title}</a>
                            {index < sections.length - 1 ? ' · ' : ''}
                        </span>
                    ))}
                </nav>
                {groups.map(({ default: Component, path }) => (
                    <Component key={path} />
                ))}
            </main>
        </ViewContext.Provider>
    );
}
