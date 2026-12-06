// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Settings as SettingsIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { Select } from '@xchain-wallet/core/ui/Select.jsx';
import {
    baseOf, NETWORK_LABELS, networkOf,
} from '../api/networks.js';
import { applyColorPreference } from '../theme/loadTheme.js';
import {
    getPreference,
    PREFERENCES,
    PREFERENCES_EVENT,
    setPreference,
} from './preferences.js';
import styles from './settingsMenu.module.css';

export const OPEN_SETTINGS_EVENT = 'xchain-explorer:open-settings';

const CHAIN = Object.freeze({
    BTC: ['bitcoin', '#F7931A'],
    DOGE: ['dogecoin', '#C2A633'],
    LTC: ['litecoin', '#345D9D'],
});

function chainDescriptor(coin) {
    const base = baseOf(coin) ?? coin.replace(/^[TR]/, '');
    const [name, color] = CHAIN[base] || ['chain', 'var(--xc-text-muted)'];
    return {
        id: `${name}-${networkOf(coin) || 'mainnet'}`,
        coin: base,
        color,
        displayName: coin,
    };
}

function browserStorage() {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        return null;
    }
}

function preferenceValues(storage, network) {
    return Object.fromEntries(PREFERENCES.map(({ key }) => [
        key,
        key === 'network' && network ? network : getPreference(key, storage),
    ]));
}

function goTo(path) {
    window.history.pushState(null, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
}

function applyTheme(value, config, storage) {
    void applyColorPreference(value, config, { storage });
}

function OptionIcon({ preferenceKey, icon }) {
    if (typeof icon === 'string' && preferenceKey === 'chain') {
        return (
            <span className={styles.optionChainBadge} aria-hidden="true">
                <ChainBadge descriptor={chainDescriptor(icon)} size="sm" />
            </span>
        );
    }
    if (typeof icon === 'string') {
        return (
            <span
                className={styles.optionTextTile}
                data-settings-option-tile=""
                aria-hidden="true"
            >
                {icon}
            </span>
        );
    }

    const Icon = icon;
    return Icon ? <Icon aria-hidden="true" width="16" height="16" /> : null;
}

function selectOptions(preference) {
    return preference.options.map((entry) => ({
        ...entry,
        icon: <OptionIcon preferenceKey={preference.key} icon={entry.icon} />,
    }));
}

export function SettingsMenu({
    config = {},
    navigate = goTo,
    network,
    storage: storageProp,
}) {
    const storage = storageProp ?? browserStorage();
    const [open, setOpen] = useState(false);
    const [values, setValues] = useState(() => preferenceValues(storage, network));
    const [panelTop, setPanelTop] = useState('0px');
    const menuRef = useRef(null);
    const triggerRef = useRef(null);
    const panelId = useId();

    useEffect(() => {
        setValues(preferenceValues(storage, network));
    }, [network, storage]);

    useEffect(() => {
        setOpen(false);
    }, [network]);

    useEffect(() => {
        const openSettings = () => setOpen(true);
        window.addEventListener(OPEN_SETTINGS_EVENT, openSettings);
        return () => window.removeEventListener(OPEN_SETTINGS_EVENT, openSettings);
    }, []);

    useEffect(() => {
        const syncPreference = (event) => {
            const { key, value } = event.detail ?? {};
            if (!PREFERENCES.some((preference) => preference.key === key)) return;
            setValues((current) => ({ ...current, [key]: value }));
        };
        window.addEventListener(PREFERENCES_EVENT, syncPreference);
        return () => window.removeEventListener(PREFERENCES_EVENT, syncPreference);
    }, []);

    useEffect(() => {
        if (!open) return undefined;

        const dismiss = (event) => {
            if (event.type === 'keydown' && event.key !== 'Escape') return;
            if (event.type === 'pointerdown' && menuRef.current?.contains(event.target)) return;
            setOpen(false);
        };
        document.addEventListener('keydown', dismiss);
        document.addEventListener('pointerdown', dismiss);
        return () => {
            document.removeEventListener('keydown', dismiss);
            document.removeEventListener('pointerdown', dismiss);
        };
    }, [open]);

    useEffect(() => {
        if (!open) return undefined;

        const measurePanelTop = () => {
            const header = triggerRef.current?.closest('header');
            const bottom = header?.getBoundingClientRect().bottom
                ?? triggerRef.current?.getBoundingClientRect().bottom
                ?? 0;
            setPanelTop(`${Math.max(0, bottom)}px`);
        };
        measurePanelTop();
        window.addEventListener('resize', measurePanelTop);
        return () => window.removeEventListener('resize', measurePanelTop);
    }, [open]);

    function changePreference(key, value) {
        if (!setPreference(key, value, storage)) return;
        setValues((current) => ({ ...current, [key]: value }));

        if (key === 'theme') applyTheme(value, config, storage);
        if (key === 'network') {
            setOpen(false);
            navigate(`/${NETWORK_LABELS[value]}`);
        }
    }

    return (
        <div ref={menuRef} className={styles.menu}>
            <button
                ref={triggerRef}
                type="button"
                className={styles.trigger}
                aria-label="Settings"
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                onClick={() => setOpen((current) => !current)}
            >
                <SettingsIcon aria-hidden="true" />
            </button>
            {open ? (
                <div
                    id={panelId}
                    className={styles.panel}
                    style={{ '--settings-panel-top': panelTop }}
                    role="dialog"
                    aria-label="Settings"
                >
                    {PREFERENCES.map((preference) => {
                        const Icon = preference.icon;
                        return (
                            <div
                                key={preference.key}
                                className={styles.row}
                                data-preference={preference.key}
                            >
                                <span className={styles.iconTile} aria-hidden="true">
                                    <Icon />
                                </span>
                                <span className={styles.copy}>
                                    <span className={styles.title}>{preference.label}</span>
                                    <span className={styles.line}>{preference.line}</span>
                                </span>
                                <span className={styles.control}>
                                    <Select
                                        aria-label={preference.label}
                                        className={styles.select}
                                        size="sm"
                                        options={selectOptions(preference)}
                                        value={values[preference.key]}
                                        onChange={(event) => (
                                            changePreference(preference.key, event.target.value)
                                        )}
                                    />
                                </span>
                            </div>
                        );
                    })}
                </div>
            ) : null}
        </div>
    );
}
