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
import { LayoutGrid, List } from 'lucide-react';
import { Card } from '../parts/Card.jsx';
import { DataTable } from '../parts/DataTable.jsx';
import { HeaderLine } from '../parts/HeaderLine.jsx';
import { Panel } from '../parts/Panel.jsx';
import { TabBar } from '../parts/TabBar.jsx';
import { Tag } from '../parts/Tag.jsx';
import explorerRules from './explorerRules.json';

const pageStyle = {
    display: 'grid',
    gap: 'var(--xc-space-5)',
    padding: 'var(--xc-space-5) 0',
};

const ruleStyle = {
    display: 'grid',
    gap: 'var(--xc-space-3)',
    padding: 'var(--xc-space-4)',
    border: 'var(--xc-card-border)',
    borderRadius: 'var(--xc-card-radius)',
    background: 'var(--xc-card-bg)',
};

const previewsStyle = {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: 'var(--xc-space-3)',
    minWidth: 0,
};

const previewStyle = {
    minWidth: 0,
    padding: 'var(--xc-space-4)',
    border: '1px solid var(--xc-border)',
    borderRadius: 'var(--xc-radius-md)',
    background: 'var(--xc-bg)',
    color: 'var(--xc-text)',
};

const tableColumns = [
    { key: 'component', label: 'Component' },
    { key: 'status', label: 'Status' },
];

const tableRows = [
    { id: 'style-rule', component: 'Style rule', status: 'Measured' },
    { id: 'live-example', component: 'Live example', status: 'Rendered' },
];

const tabItems = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'details', label: 'Details', icon: List },
];

function themePath(config) {
    const file = config?.theme?.file;
    if (typeof file === 'string' && /^\/(?!\/)/.test(file) && !file.includes(':')) return file;
    const id = config?.theme?.default;
    return typeof id === 'string' && id ? `/themes/${encodeURIComponent(id)}.json` : null;
}

function tokenStyle(theme, mode) {
    return Object.fromEntries(Object.entries(theme?.modes?.[mode]?.tokens ?? {})
        .filter(([name]) => name.startsWith('--xc-')));
}

function useThemeStyles(config) {
    const [themeStyles, setThemeStyles] = useState({ light: {}, dark: {} });

    useEffect(() => {
        const path = themePath(config);
        if (!path || typeof globalThis.fetch !== 'function') return undefined;
        const controller = new AbortController();
        globalThis.fetch(path, { cache: 'no-cache', signal: controller.signal })
            .then((response) => (response.ok ? response.json() : null))
            .then((theme) => {
                if (theme) {
                    setThemeStyles({
                        light: tokenStyle(theme, 'light'),
                        dark: tokenStyle(theme, 'dark'),
                    });
                }
            })
            .catch(() => {});
        return () => controller.abort();
    }, [config]);

    return themeStyles;
}

function Example({ name }) {
    if (name === 'container') {
        return <main style={{ padding: 'var(--xc-space-4)' }}>Explorer container</main>;
    }
    if (name === 'card') {
        return <Card title="Card">Explorer card content</Card>;
    }
    if (name === 'panel') {
        return <Panel headLeft="Panel">Explorer panel content</Panel>;
    }
    if (name === 'tabBar') {
        return <TabBar items={tabItems} value="overview" />;
    }
    if (name === 'table') {
        return <DataTable columns={tableColumns} rows={tableRows} rowKey="id" />;
    }
    if (name === 'button') {
        return <button type="button">Explorer action</button>;
    }
    if (name === 'badge') {
        return <Tag ok>Measured</Tag>;
    }
    if (name === 'input') {
        return <input aria-label="Example input" defaultValue="Explorer value" />;
    }
    if (name === 'heading') {
        return <h2 style={{ margin: 0 }}>Explorer heading</h2>;
    }
    return null;
}

function displayValue(value) {
    return typeof value === 'string' ? value : JSON.stringify(value);
}

function measuredPage(page) {
    try {
        return new URL(page).pathname;
    } catch {
        return page;
    }
}

function ThemePreview({ mode, style, example }) {
    return (
        <div
            data-theme-preview={mode}
            data-xc-theme={mode}
            style={{ ...previewStyle, ...style, colorScheme: mode }}
        >
            <strong style={{ display: 'block', marginBottom: 'var(--xc-space-3)' }}>
                {mode === 'light' ? 'Light' : 'Dark'}
            </strong>
            <Example name={example} />
        </div>
    );
}

function Rule({ rule, themeStyles }) {
    return (
        <section data-rule-id={rule.id} id={rule.id} style={ruleStyle}>
            <div>
                <h2 style={{ margin: 0 }}>{rule.id}</h2>
                <p style={{ marginBottom: 0 }}>
                    <strong>{rule.component}</strong>
                    {' · '}
                    <code>{rule.property}</code>
                    {' = '}
                    <code>{displayValue(rule.value)}</code>
                </p>
            </div>
            <div>
                <strong>Measured on</strong>
                <ul>
                    {rule.measuredOn.map((page) => (
                        <li key={page}><a href={page}>{measuredPage(page)}</a></li>
                    ))}
                </ul>
            </div>
            <div style={previewsStyle}>
                <ThemePreview mode="light" style={themeStyles.light} example={rule.example} />
                <ThemePreview mode="dark" style={themeStyles.dark} example={rule.example} />
            </div>
        </section>
    );
}

export function StyleGuidePage({ config }) {
    const themeStyles = useThemeStyles(config);
    return (
        <main style={pageStyle}>
            <div>
                <HeaderLine title="Style guide" sub="XChain Explorer" />
                <p style={{ margin: 0, color: 'var(--xc-text-muted)' }}>
                    Live examples of every measured Explorer rule in light and dark themes.
                </p>
            </div>
            {explorerRules.rules.map((rule) => (
                <Rule key={rule.id} rule={rule} themeStyles={themeStyles} />
            ))}
        </main>
    );
}
