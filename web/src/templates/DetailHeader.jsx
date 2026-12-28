// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { createElement } from 'react';

import { Card } from '../parts/Card.jsx';
import { HeaderLine } from '../parts/HeaderLine.jsx';
import { SheetRows } from '../parts/SheetRows.jsx';
import entityStyles from '../parts/entityHeader.module.css';

function HeaderArt({ model }) {
    const content = model.art ?? (model.icon
        ? createElement(model.icon, { 'aria-hidden': true })
        : null);

    return (
        <div
            className={entityStyles.art}
            role={content ? 'img' : undefined}
            aria-label={content ? `${model.title} illustration` : undefined}
        >
            {content}
        </div>
    );
}

export function DetailHeader({ model }) {
    return (
        <Card className={entityStyles.card}>
            <div className={entityStyles.shell}>
                <HeaderArt model={model} />
                <div className={entityStyles.main}>
                    <HeaderLine
                        title={model.title}
                        sub={model.sub ?? model.subLine ?? model.subtitle}
                        actions={model.actions}
                        className={entityStyles.identity}
                    />
                    <div className={entityStyles.sheet}>
                        <SheetRows rows={model.left ?? model.leftRows ?? []} />
                        <SheetRows rows={model.right ?? model.rightRows ?? []} />
                    </div>
                </div>
            </div>
        </Card>
    );
}
