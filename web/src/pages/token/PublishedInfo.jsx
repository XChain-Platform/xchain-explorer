/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

import { Card } from '../../parts/Card.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { PublishedPlaceholder } from './EmptyOverview.jsx';
import { publishedInfo } from './publishedInfo.js';
import styles from './publishedInfo.module.css';

export function PublishedInfo({
    tis, isFilePath, plainDescription = null, metadataFailed = false,
}) {
    const info = publishedInfo(tis, isFilePath);
    const description = tis == null ? plainDescription : info.description;
    const descriptionClass = [
        styles['p-description'],
        tis == null ? styles.plainDescription : '',
    ].filter(Boolean).join(' ');
    const isEmpty = info.description === null
        && info.website === null
        && info.categories.length === 0
        && info.files.length === 0;

    return (
        <Card title="Published information">
            <h3 className={styles['p-published-name']}>{info.name}</h3>
            {description !== null
                ? <p className={descriptionClass}>{description}</p>
                : null}
            {isEmpty ? (
                <PublishedPlaceholder
                    hasDescription={description !== null}
                    metadataFailed={tis == null && metadataFailed}
                />
            ) : null}
            {info.website !== null ? (
                <div className={styles['p-info-block']}>
                    <div>Website</div>
                    <div className={styles['p-info-link']}>
                        {info.website.href !== null
                            ? <a href={info.website.href}>{info.website.text}</a>
                            : info.website.text}
                    </div>
                </div>
            ) : null}
            {info.categories.length > 0 ? (
                <div className={styles['p-info-block']}>
                    <div>Categories</div>
                    <div className={styles['p-categories']}>
                        {info.categories.map((category, index) => (
                            <Tag key={`${category.type}:${category.data}:${index}`}>
                                {category.type}: {category.data}
                            </Tag>
                        ))}
                    </div>
                </div>
            ) : null}
            {info.files.length > 0 ? (
                <div className={styles['p-info-block']}>
                    <div>Files</div>
                    <ul className={styles['p-files']}>
                        {info.files.map((file, index) => (
                            <li key={`${file.name}:${file.type}:${index}`}>
                                <strong>{file.title}</strong>
                                <span>{file.name}</span>
                                <span>{file.type}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            ) : null}
        </Card>
    );
}
