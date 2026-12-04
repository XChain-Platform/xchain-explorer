// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Fragment } from 'react';
import { Card } from '../parts/Card.jsx';
import { HeaderLine } from '../parts/HeaderLine.jsx';

const modules = import.meta.glob('./static/*.js', { eager: true });
const pages = new Map(Object.values(modules)
    .flatMap((module) => module.configs ?? [])
    .map((config) => [config.path, config]));

const pageStyle = {
    padding: 'var(--xc-space-5) 0',
};

function childrenOf(node) {
    return (node.children ?? []).map((child, index) => (
        <Fragment key={index}>{renderNode(child)}</Fragment>
    ));
}

function renderHeading(block) {
    const level = Math.min(6, Math.max(2, Number(block.level) || 2));
    const Heading = `h${level}`;
    return <Heading>{childrenOf(block)}</Heading>;
}

function renderList(block) {
    return (
        <ol style={{ listStyleType: block.style ?? 'decimal' }}>
            {(block.items ?? []).map((item, index) => (
                <Fragment key={index}>
                    <li>{childrenOf(item)}</li>
                    {' '}
                </Fragment>
            ))}
        </ol>
    );
}

function renderNode(node) {
    if (typeof node === 'string') return node;
    if (!node || typeof node !== 'object') return null;

    if (node.type === 'heading') return renderHeading(node);
    if (node.type === 'paragraph') return <p>{childrenOf(node)}</p>;
    if (node.type === 'ordered-list') return renderList(node);
    if (node.type === 'link') {
        return <a href={node.href} title={node.title}>{childrenOf(node)}</a>;
    }
    if (node.type === 'strong') return <strong>{childrenOf(node)}</strong>;
    if (node.type === 'image') return <img src={node.src} alt={node.alt ?? ''} />;
    return null;
}

export function StaticPage({ staticPath, page: suppliedPage }) {
    const page = suppliedPage ?? pages.get(staticPath);
    if (!page) return null;

    return (
        <main style={pageStyle}>
            <HeaderLine title={page.title} />
            <Card>
                {' '}
                {page.blocks.map((block, index) => (
                    <Fragment key={index}>
                        {renderNode(block)}
                        {' '}
                    </Fragment>
                ))}
            </Card>
        </main>
    );
}
