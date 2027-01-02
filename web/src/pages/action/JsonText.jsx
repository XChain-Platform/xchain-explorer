// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { memo } from 'react';
import fileStyles from './fileContent.module.css';
import styles from './jsonText.module.css';

const INDENT = 4;

function Part({ kind, pieces }) {
    const content = pieces.map((piece, index) => (typeof piece === 'string' ? piece
        : <span key={index} className={styles.mark} data-code={piece.code}>{piece.text}</span>));
    return kind === null ? content : <span className={styles[kind]}>{content}</span>;
}

// A JSON text with one name and value per line. Spaces and line ends are real
// characters, so a copied selection is the same JSON.
export const JsonText = memo(function JsonText({ lines }) {
    return (
        <pre className={`${fileStyles.text} ${styles.json}`} dir="ltr" tabIndex={0}>
            {lines.map(({ depth, parts }, index) => (
                <span key={index} className={styles.line}>
                    {' '.repeat(depth * INDENT)}
                    <span className={styles.entry} style={depth ? { '--indent': `${depth * INDENT}ch` } : undefined}>
                        {parts.map((part, place) => <Part key={place} {...part} />)}
                    </span>
                    {index < lines.length - 1 ? '\n' : null}
                </span>
            ))}
        </pre>
    );
});
