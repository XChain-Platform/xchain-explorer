// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Panel } from '../../parts/Panel.jsx';
import { fileCountLabel } from './publishedInfo.js';
import { PublishedInfo } from './PublishedInfo.jsx';
import { Stage } from './Stage.jsx';
import styles from './overview.module.css';

export function OverviewTab({
    tis,
    plainDescription = null,
    metadataFailed = false,
    isFilePath,
    coin,
    readText,
    id = 'token-panel',
}) {
    const files = fileCountLabel(tis);

    return (
        <Panel
            id={id}
            headLeft="Creator overview"
            headRight={files.notice ? `first ${files.count} ${files.unit} shown` : `${files.count} ${files.unit}`}
        >
            <div className={styles.overview}>
                <Stage tis={tis} isFilePath={isFilePath} readText={readText} />
                <PublishedInfo
                    tis={tis}
                    isFilePath={isFilePath}
                    coin={coin}
                    plainDescription={plainDescription}
                    metadataFailed={metadataFailed}
                />
            </div>
        </Panel>
    );
}
