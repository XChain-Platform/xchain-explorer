// Copyright © 2025–2026 Dankest, LLC
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useState } from 'react';

import { OptionSwitch } from '../../../parts/landing/OptionSwitch.jsx';
import { LiveExample } from '../../kit.jsx';

export const title = 'OptionSwitch';
export const order = 130;

const options = [
    { value: 'usd', label: 'USD' },
    { value: 'eur', label: 'EUR' },
    { value: 'gbp', label: 'GBP' },
];

export default function OptionSwitchDemo() {
    const [value, setValue] = useState('eur');

    return (
        <LiveExample label="OptionSwitch">
            <OptionSwitch
                label="Fiat currency"
                options={options}
                value={value}
                onChange={setValue}
            />
        </LiveExample>
    );
}
