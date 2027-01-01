// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ReceiptText, Store } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { LinkButton, LinkButtons } from '../../parts/LinkButton.jsx';
import { Footer } from '../../shell/Footer.jsx';
import { Header } from '../../shell/Header.jsx';
import { PhoneTaskMenu } from '../../shell/PhoneTaskMenu.jsx';
import { Search } from '../../shell/Search.jsx';
import { SearchResults } from '../../shell/SearchResults.jsx';
import { SearchSuggest } from '../../shell/SearchSuggest.jsx';
import { SettingsMenu } from '../../shell/SettingsMenu.jsx';
import { TopMenu } from '../../shell/TopMenu.jsx';
import { DATA_MENU } from '../../shell/dataMenu.js';
import { navIcon } from '../../shell/navIcons.js';
import { PREFERENCES } from '../../shell/preferences.js';
import { TASK_MENUS } from '../../shell/taskMenus.js';
import {
    Guidance, LiveExample, Markup, Section,
} from '../kit.jsx';

export const order = 30;

export const sections = [
    { id: 'app-header', title: 'App header' },
    { id: 'phone-task-menu', title: 'Phone task menu' },
    { id: 'footer', title: 'Footer' },
    { id: 'page-header', title: 'Page header' },
];

const shellFrame = {
    border: '1px solid var(--xc-border)',
    borderRadius: 'var(--xc-radius-md)',
    overflow: 'hidden',
};

function memoryStorage() {
    const values = new Map();
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
    };
}

function changeInput(input, value) {
    const view = input.ownerDocument.defaultView;
    const setter = Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, 'value').set;
    setter.call(input, value);
    input.dispatchEvent(new view.Event('input', { bubbles: true }));
    input.dispatchEvent(new view.FocusEvent('focusin', { bubbles: true }));
}

function HeaderPreview({ open }) {
    const root = useRef(null);

    useEffect(() => {
        const element = root.current;
        if (open === 'menu') {
            [...element.querySelectorAll('button')]
                .find((button) => button.textContent.trim() === 'Blockchain')
                ?.click();
        }
        if (open === 'search') {
            changeInput(element.querySelector('input[type="search"]'), 'va');
        }
        if (open === 'settings') {
            element.querySelector('button[aria-label="Settings"]')?.click();
        }
    }, [open]);

    return (
        <div ref={root} style={shellFrame}>
            <Header
                config={{ defaultNetwork: 'testnet' }}
                network="testnet"
                coin="TBTC"
                page="token"
                navigate={() => {}}
                storage={memoryStorage()}
            />
        </div>
    );
}

function fixtureGroup(label) {
    if (label === DATA_MENU.history.label) {
        return {
            label,
            icon: DATA_MENU.history.icon,
            single: true,
            items: [{ ...DATA_MENU.history, href: '/TBTC/history' }],
        };
    }
    if (label === 'API') {
        const icon = navIcon('API');
        return {
            label,
            icon,
            single: true,
            items: [{ label, icon, href: '/api' }],
        };
    }

    const group = DATA_MENU.groups.find((entry) => entry.label === label);
    return {
        label,
        icon: group.icon,
        single: false,
        items: group.items.map((item) => ({
            ...item,
            href: `/TBTC/${item.path}`,
        })),
    };
}

const phoneMenus = TASK_MENUS.map((menu) => {
    const columns = menu.columns.map((column) => column.map(fixtureGroup));
    const groups = new Map(columns.flat().map((group) => [group.label, group]));
    const featured = menu.featured.map((item) => {
        const page = groups.get(item.group).items.find(({ label }) => label === item.item);
        return {
            ...page,
            label: item.label ?? page.label,
            note: item.note,
        };
    });

    return {
        ...menu,
        columns,
        featured,
        pageCount: columns.flat().reduce(
            (total, group) => total + group.items.length,
            0,
        ),
    };
});

const phoneAbout = {
    label: 'About',
    href: '/about',
    icon: navIcon('About'),
};

function AppHeaderSection() {
    return (
        <Section
            id="app-header"
            title="App header"
            tag="CANONICAL · Header"
            kicker="The persistent Explorer bar combines brand, task navigation, search, and preferences."
        >
            <Guidance
                what={<>The real <code>Header</code> with the XChain logo, four icon-labelled task menus, About, search suggestions, and the settings dialog.</>}
                when="Mount once above every Explorer route."
                whenNot="Do not reproduce header controls inside page content or route templates."
                sizing={<>The search input follows <code>input-font-size</code>: 16px (<code>--xc-text-lg</code>) in <code>explorerRules.json</code>; the shell changes its menu treatment responsively.</>}
                variants="Desktop task dropdowns and the compact Menu treatment share the same destinations."
                doRule="Keep the logo first, task destinations in their ruled order, and Settings last."
                dontRule="Do not add route-specific controls or perform live searches in catalogue examples."
            />
            <Markup>
{`<Header
    config={config}
    network="testnet"
    coin="TBTC"
    page="token"
/>`}
            </Markup>
            <LiveExample label="App header, task menu open" minHeight={520} padded={false}>
                <HeaderPreview open="menu" />
            </LiveExample>
            <LiveExample label="App header, search suggestions open" minHeight={360} padded={false}>
                <HeaderPreview open="search" />
            </LiveExample>
            <LiveExample label="App header, settings open" minHeight={620} padded={false}>
                <HeaderPreview open="settings" />
            </LiveExample>
        </Section>
    );
}

function PhoneMenuSection() {
    return (
        <Section
            id="phone-task-menu"
            title="Phone task menu"
            tag="CANONICAL · Phone navigation"
            kicker="The phone menu turns the four task families into featured destinations and expandable page groups."
        >
            <Guidance
                what={<>The real <code>PhoneTaskMenu</code> with Blockchain, Trade, Network, Developers, and the final About row.</>}
                when="Use inside the phone Menu dropdown when desktop task menus no longer fit."
                whenNot="Do not use it as in-page tabs, a desktop sidebar, or a standalone route."
                sizing="Designed for the 390px phone frame and fills the available dropdown width."
                variants="Each task family has featured tiles and one expandable All pages group."
                doRule="Keep the task order, icons, featured notes, complete page groups, and About last."
                dontRule="Do not hide destinations on phone or replace the grouped menu with an unlabelled icon grid."
            />
            <Markup>
{`<PhoneTaskMenu menus={menus} about={about} />`}
            </Markup>
            <LiveExample label="Phone task menu" minHeight={980} padded={false}>
                <PhoneTaskMenu menus={phoneMenus} about={phoneAbout} />
            </LiveExample>
        </Section>
    );
}

function FooterSection() {
    return (
        <Section
            id="footer"
            title="Footer"
            tag="CANONICAL · Footer"
            kicker="The shared footer closes every route with Explorer, XChain, legal, social, and trademark links."
        >
            <Guidance
                what={<>The real <code>Footer</code>, including the Explorer brand, three link columns, social links, trademark, and copyright.</>}
                when="Render after the route main on every full Explorer page."
                whenNot="Do not place it inside cards, panels, dialogs, or loading placeholders."
                sizing={<>Footer headings follow <code>heading-font-size-footer</code>: 14px (<code>--xc-text-sm</code>) in <code>explorerRules.json</code>.</>}
                variants="Links resolve against the active network and coin while the shared brand and legal content stay fixed."
                doRule="Preserve the ruled column order, icons, external-link behavior, trademark, and copyright."
                dontRule="Do not fork footer copy or substitute route-local links."
            />
            <Markup>
{`<Footer network="testnet" coin="TBTC" />`}
            </Markup>
            <LiveExample label="Explorer footer" minHeight={760} padded={false}>
                <Footer network="testnet" coin="TBTC" />
            </LiveExample>
        </Section>
    );
}

function PageHeaderSection() {
    return (
        <Section
            id="page-header"
            title="Page header"
            tag="CANONICAL · HeaderLine"
            kicker="HeaderLine introduces a routed page and optionally keeps its primary action on the same row."
        >
            <Guidance
                what={<>The real <code>HeaderLine</code> with a page title, optional supporting detail, tags, mark, and actions.</>}
                when="Use once at the start of a routed page or page state."
                whenNot="Do not use it for card titles, section headings, or navigation labels."
                sizing={<>The page title follows <code>heading-font-size-page-title</code>: 20px (<code>--xc-text-xl</code>), <code>heading-padding</code>: 0px on every edge, and <code>heading-font-weight</code>: 700 in <code>explorerRules.json</code>.</>}
                variants="Title only, supporting detail, tags or mark, and one or more actions in the action lane."
                doRule="Keep one concise page title and pass actions through the actions prop."
                dontRule="Do not hand-build page-title rows or put primary actions in the title text."
            />
            <Markup>
{`<HeaderLine title="Transactions" sub="Testnet" />

<HeaderLine
    title="Transactions"
    sub="Testnet"
    actions={[<button type="button">Export</button>]}
/>`}
            </Markup>
            <LiveExample label="Page header without an action">
                <HeaderLine title="Transactions" sub="Testnet" />
            </LiveExample>
            <LiveExample label="Page header with an action">
                <HeaderLine
                    title="Transactions"
                    sub="Testnet"
                    actions={[<button type="button" key="export">Export</button>]}
                />
            </LiveExample>
            <LiveExample label="Link buttons to related pages, one of them filled">
                <LinkButtons>
                    <LinkButton primary icon={Store} href="/TBTC/dispenser/39">View dispenser</LinkButton>
                    <LinkButton icon={ReceiptText} href="/TBTC/action/39">View transaction</LinkButton>
                </LinkButtons>
            </LiveExample>
        </Section>
    );
}

export default function ShellSection() {
    return (
        <>
            <AppHeaderSection />
            <PhoneMenuSection />
            <FooterSection />
            <PageHeaderSection />
        </>
    );
}
