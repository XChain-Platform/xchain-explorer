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
import { Card } from '../../parts/Card.jsx';
import { EllipsisText } from '../../parts/EllipsisText.jsx';
import { Panel } from '../../parts/Panel.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { amt, int } from '../../parts/format.js';
import { pageOf } from '../../links/fieldLinks.js';
import { DescriptionValue } from './DescriptionValue.jsx';
import { tokenDetailRows } from './detailRows.js';
import styles from './token.module.css';

function displayValue(row, { coin, readFileName } = {}) {
    if (row.kind === 'address') {
        if (row.value == null) return amt(null);
        const href = pageOf('address', row.value, coin);
        return href
            ? <a href={href} title={row.value} style={{ display: 'block', minWidth: 0 }}><AddressText address={row.value} /></a>
            : <AddressText address={row.value} />;
    }
    if (row.kind === 'int') return int(row.value);
    if (row.kind === 'amount') return amt(row.value, row.decimals);
    if (row.kind === 'list') return row.value.length ? row.value.join(', ') : amt(null);
    if (row.multiline && row.value != null && row.value !== '') {
        return <DescriptionValue text={String(row.value)} coin={coin} readFileName={readFileName} />;
    }
    return row.value == null || row.value === '' ? amt(null) : String(row.value);
}

export function DetailsTab({ token, coin, readFileName, id = 'token-panel' }) {
    const rows = tokenDetailRows(token).map((row) => ({
        key: row.label,
        label: row.label,
        value: row.multiline || ['address', 'int', 'amount'].includes(row.kind)
            ? displayValue(row, { coin, readFileName })
            : <EllipsisText>{displayValue(row)}</EllipsisText>,
    }));
    return (
        <Panel id={id} className={styles.detailsPanel}>
            <Card title="Details" className={styles.detailsCard}>
                <SheetRows rows={rows} />
            </Card>
        </Panel>
    );
}
