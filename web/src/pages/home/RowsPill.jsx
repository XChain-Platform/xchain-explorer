/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { Rows3 } from 'lucide-react';
import { usePreference } from '../../shell/preferences.js';
import { OPEN_SETTINGS_EVENT } from '../../shell/SettingsMenu.jsx';
import styles from './rowsPill.module.css';

export function RowsPill() {
    const rows = usePreference('rows');

    return (
        <button
            type="button"
            className={styles.pill}
            aria-label={`Rows per page: ${rows}`}
            onClick={() => window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT))}
        >
            <Rows3 aria-hidden="true" />
            <span>{rows} rows</span>
        </button>
    );
}
