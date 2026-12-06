// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ViewFrame, WidthTriptych } from './frames.jsx';
import styles from './styleGuide.module.css';

export function Section({ id, title, tag, kicker, children }) {
    return (
        <section id={id} className={styles.section}>
            <h2>
                {title}
                {tag ? <span className={styles.h2Tag}>({tag})</span> : null}
            </h2>
            {kicker ? <p className={styles.kicker}>{kicker}</p> : null}
            {children}
        </section>
    );
}

export function Guidance({
    what, when, whenNot, sizing, variants, doRule, dontRule,
}) {
    return (
        <div className={styles.guide}>
            <dl>
                <dt>What</dt><dd>{what}</dd>
                <dt>When</dt><dd>{when}</dd>
                <dt>When not</dt><dd>{whenNot}</dd>
                <dt>Sizing</dt><dd>{sizing}</dd>
                <dt>Variants</dt><dd>{variants}</dd>
                <dt className={styles.do}>Do</dt><dd>{doRule}</dd>
                <dt className={styles.dont}>Don't</dt><dd>{dontRule}</dd>
            </dl>
        </div>
    );
}

export function Markup({ children }) {
    return (
        <div className={styles.markup}>
            <pre><code>{children}</code></pre>
        </div>
    );
}

export function LiveExample({ label, minHeight, padded = true, children }) {
    return (
        <div className={styles.example}>
            {label ? <p className={styles.exampleLabel}>{label}</p> : null}
            <ViewFrame title={label} minHeight={minHeight} padded={padded}>
                {children}
            </ViewFrame>
        </div>
    );
}

export function TemplateExample({ label, render, minHeight }) {
    return (
        <div className={`${styles.example} ${styles.exampleWide}`}>
            <p className={styles.exampleLabel}>{label} · phone / tablet / desktop</p>
            <WidthTriptych title={label} render={render} minHeight={minHeight} />
        </div>
    );
}
