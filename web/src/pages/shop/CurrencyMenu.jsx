// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Check, ChevronDown, Search } from 'lucide-react';
import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';

import { counted } from '../../dispenser/dispenser.js';
import { int } from '../../parts/format.js';
import { Currency } from './TokenArt.jsx';
import styles from './currencyMenu.module.css';

// From this many entries on a search field stands on top.
const SEARCH_FROM = 9;
const STEPS = Object.freeze({ ArrowDown: 1, ArrowUp: -1, PageDown: 6, PageUp: -6, Home: -Infinity, End: Infinity });

const Option = memo(function Option({ id, coin, option, all, selected, active, onPick, onPoint }) {
    return (
        <li
            id={id}
            role="option"
            aria-selected={selected}
            className={active ? styles.active : undefined}
            title={option?.code}
            onClick={() => onPick(option?.key ?? null)}
            onMouseMove={active ? undefined : () => onPoint(id)}
        >
            {option ? <Currency coin={coin} currency={option} /> : <strong>{all}</strong>}
            {option ? <span className={styles.count}>{counted(option.count, 'dispenser')}</span> : null}
            <Check className={styles.check} size={16} aria-hidden="true" />
        </li>
    );
});

/** Finds the entries a text names, those that begin with it first. */
export function searchCurrencies(options, text) {
    const wanted = text.trim().toLowerCase();
    if (wanted === '') return options;
    const found = options.filter(({ code }) => code.toLowerCase().includes(wanted));
    const begins = ({ code }) => code.toLowerCase().startsWith(wanted);
    return [...found.filter(begins), ...found.filter((option) => !begins(option))];
}

function endText(options, total, found, text) {
    if (text.trim() !== '') return `${int(found.length)} of ${int(options.length)}`;
    return total > options.length
        ? `The ${int(options.length)} most used of ${int(total)}`
        : `${int(options.length)} to choose from`;
}

function Panel({ id, coin, label, options, total, value, all, onPick, onClose }) {
    const [text, setText] = useState('');
    const searches = options.length >= SEARCH_FROM;
    const found = useMemo(() => searchCurrencies(options, text), [options, text]);
    const rows = useMemo(() => (all && text.trim() === '' ? [null, ...found] : found), [all, found, text]);
    // An id holds no spaces, a name can.
    const idOf = (row) => `${id}-${encodeURIComponent(row?.key ?? '')}`;
    const [active, setActive] = useState(() => idOf(options.find(({ key }) => key === value) ?? rows[0]));
    const list = useRef(null);
    const field = useRef(null);
    const typed = useRef({ text: '', at: 0 });
    const position = Math.max(0, rows.findIndex((row) => idOf(row) === active));
    const activeId = rows.length > 0 ? idOf(rows[position]) : undefined;

    useEffect(() => { (field.current ?? list.current).focus({ preventScroll: true }); }, []);

    // Scrolls inside the list only, so that the page stays where it is.
    useEffect(() => {
        const box = list.current;
        const row = activeId && document.getElementById(activeId);
        if (!row) return;
        if (row.offsetTop < box.scrollTop) box.scrollTop = row.offsetTop;
        const below = row.offsetTop + row.offsetHeight - box.clientHeight;
        if (below > box.scrollTop) box.scrollTop = below;
    }, [activeId]);

    function search(next) {
        setText(next);
        const [first] = searchCurrencies(options, next);
        setActive(idOf(next.trim() === '' ? options.find(({ key }) => key === value) : first));
    }

    // Finds an entry by its first letters where there is no search field.
    function jump(letter) {
        const now = Date.now();
        const begun = now - typed.current.at < 800 ? typed.current.text + letter : letter;
        typed.current = { text: begun, at: now };
        const row = options.find(({ code }) => code.toLowerCase().startsWith(begun.toLowerCase()));
        if (row) setActive(idOf(row));
    }

    function onKeyDown(event) {
        const { key } = event;
        if (event.nativeEvent.isComposing) return;
        if (Object.hasOwn(STEPS, key) && !(searches && text !== '' && (key === 'Home' || key === 'End'))) {
            event.preventDefault();
            if (rows.length === 0) return;
            setActive(idOf(rows[Math.min(rows.length - 1, Math.max(0, position + STEPS[key]))]));
        } else if (key === 'Enter' || (key === ' ' && !searches)) {
            event.preventDefault();
            if (rows.length > 0) onPick(rows[position]?.key ?? null);
        } else if (key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            onClose();
        } else if (key === 'Tab') {
            // The focus goes back first, so that Tab leaves from the button.
            onClose();
        } else if (!searches && key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
            jump(key);
        }
    }

    return (
        <div className={styles.panel} onKeyDown={onKeyDown}>
            {searches ? (
                <label className={styles.search}>
                    <Search size={16} aria-hidden="true" />
                    <input
                        ref={field}
                        type="text"
                        role="combobox"
                        aria-label="Search a coin or token"
                        aria-autocomplete="list"
                        aria-expanded="true"
                        aria-controls={id}
                        aria-activedescendant={activeId}
                        placeholder="Search a coin or token"
                        autoComplete="off"
                        autoCapitalize="off"
                        spellCheck="false"
                        value={text}
                        onChange={(event) => search(event.target.value)}
                    />
                </label>
            ) : null}
            <ul
                className={styles.options}
                id={id}
                ref={list}
                role="listbox"
                aria-label={label}
                tabIndex={searches ? -1 : 0}
                aria-activedescendant={searches ? undefined : activeId}
            >
                {rows.map((row) => (
                    <Option
                        id={idOf(row)}
                        coin={coin}
                        option={row}
                        all={all}
                        selected={(row?.key ?? null) === value}
                        active={idOf(row) === activeId}
                        onPick={onPick}
                        onPoint={setActive}
                        key={row?.key ?? ''}
                    />
                ))}
            </ul>
            {searches ? (
                <p className={styles.end} role="status">
                    {found.length === 0 ? 'No dispenser here takes that.' : endText(options, total, found, text)}
                </p>
            ) : null}
        </div>
    );
}

/**
 * Picks one coin or token out of any number of them.
 *
 * `value` is the key of the chosen one. With `all` there is a first entry for no choice, and
 * `value` and the answer are null for it. `total` is the true number where `options` are fewer.
 */
export function CurrencyMenu({
    coin, label, options, value, onChange, total = options.length, all = null, small = false,
}) {
    const [open, setOpen] = useState(false);
    const box = useRef(null);
    const button = useRef(null);
    const id = useId();
    const current = options.find(({ key }) => key === value);
    // Keeps one function for all entries, so that a step draws two of them and not hundreds.
    const pick = useRef(null);
    pick.current = (key) => {
        close();
        if (key !== value) onChange(key);
    };
    const onPick = useRef((key) => pick.current(key)).current;

    function close() {
        setOpen(false);
        button.current?.focus({ preventScroll: true });
    }

    useEffect(() => {
        if (!open) return undefined;
        const outside = (event) => { if (!box.current?.contains(event.target)) setOpen(false); };
        document.addEventListener('pointerdown', outside);
        return () => document.removeEventListener('pointerdown', outside);
    }, [open]);

    return (
        <div className={`${styles.menu} ${small ? styles.small : ''}`.trim()} ref={box}>
            <button
                ref={button}
                className={styles.trigger}
                type="button"
                aria-label={`${label}: ${current?.code ?? 'all'}`}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={open ? id : undefined}
                title={current?.code}
                onClick={() => setOpen(!open)}
                onKeyDown={(event) => {
                    if (open || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
                    event.preventDefault();
                    setOpen(true);
                }}
            >
                {current ? <Currency coin={coin} currency={current} /> : <span>{all}</span>}
                <ChevronDown size={18} aria-hidden="true" />
            </button>
            {open ? (
                <Panel
                    id={id}
                    coin={coin}
                    label={label}
                    options={options}
                    total={total}
                    value={value}
                    all={all}
                    onPick={onPick}
                    onClose={close}
                />
            ) : null}
        </div>
    );
}
