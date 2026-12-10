// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import styles from './optionSwitch.module.css';

function nextOptionIndex(key, index, optionCount) {
    if (key === 'Home') return 0;
    if (key === 'End') return optionCount - 1;
    if (key === 'ArrowRight') return (index + 1) % optionCount;
    if (key === 'ArrowLeft') return (index - 1 + optionCount) % optionCount;
    return null;
}

export function OptionSwitch({ label, options, value, onChange }) {
    const choose = (nextValue) => {
        if (nextValue !== value) onChange(nextValue);
    };

    const onKeyDown = (event, index) => {
        const nextIndex = nextOptionIndex(event.key, index, options.length);
        if (nextIndex === null) return;

        event.preventDefault();
        const nextOption = options[nextIndex];
        choose(nextOption.value);
        event.currentTarget.parentElement?.children[nextIndex]?.focus();
    };

    return (
        <div className={styles.switch} role="radiogroup" aria-label={label}>
            {options.map((option, index) => {
                const checked = option.value === value;
                return (
                    <button
                        className={styles.option}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        tabIndex={checked ? 0 : -1}
                        key={option.value}
                        onClick={() => choose(option.value)}
                        onKeyDown={(event) => onKeyDown(event, index)}
                    >
                        {option.label}
                    </button>
                );
            })}
        </div>
    );
}
