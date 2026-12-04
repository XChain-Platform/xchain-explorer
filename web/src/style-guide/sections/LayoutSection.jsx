// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useState } from 'react';
import {
    CircleDollarSign, FileText, LayoutGrid, List, ScrollText, WalletCards,
} from 'lucide-react';
import { FittedDetails } from '../../lists/cells.jsx';
import { Card } from '../../parts/Card.jsx';
import { MorePanel } from '../../parts/MorePanel.jsx';
import { Panel } from '../../parts/Panel.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { StatCard } from '../../parts/StatCard.jsx';
import { TabBar } from '../../parts/TabBar.jsx';
import explorerRules from '../explorerRules.json';
import {
    Guidance, LiveExample, Markup, Section,
} from '../kit.jsx';

export const order = 40;

export const sections = [
    { id: 'card', title: 'Card' },
    { id: 'panel', title: 'Panel' },
    { id: 'stat-card', title: 'Stat card' },
    { id: 'tab-bar', title: 'Tab bar' },
    { id: 'more-panel', title: 'More panel' },
    { id: 'sheet-rows', title: 'Sheet rows' },
];

const rules = new Map(explorerRules.rules.map((rule) => [rule.id, rule.value]));
const measured = (id) => rules.get(id);

const tabItems = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'activity', label: 'Activity', icon: List },
    { id: 'documents', label: 'Documents', icon: FileText },
];

const moreItems = [
    {
        id: 'overview',
        label: 'Overview',
        icon: LayoutGrid,
        group: 'record',
        groupLabel: 'Record',
        groupIcon: WalletCards,
    },
    {
        id: 'activity',
        label: 'Activity',
        icon: List,
        group: 'record',
        groupLabel: 'Record',
        groupIcon: WalletCards,
    },
    {
        id: 'fees',
        label: 'Fees',
        icon: CircleDollarSign,
        group: 'technical',
        groupLabel: 'Technical',
        groupIcon: ScrollText,
    },
];

const sheetRows = [
    { key: 'network', label: 'Network', value: 'XChain testnet' },
    { key: 'height', label: 'Block height', value: '1,234,567' },
    ['Status', <strong key="confirmed">Confirmed</strong>],
];

const stackStyle = {
    display: 'grid',
    gap: 'var(--xc-space-3)',
};

function TabBarExample() {
    const [active, setActive] = useState('overview');
    return (
        <div style={stackStyle}>
            <TabBar
                id="style-guide-layout-tabs"
                panelId="style-guide-layout-panel"
                items={tabItems}
                value={active}
                onChange={setActive}
                counts={{ overview: 12, activity: 0, documents: 3 }}
            />
            <Panel
                id="style-guide-layout-panel"
                labelledBy={`style-guide-layout-tabs-tab-${active}`}
            >
                {tabItems.find((item) => item.id === active)?.label} panel
            </Panel>
        </div>
    );
}

function CardSection() {
    return (
        <Section
            id="card"
            title="Card"
            tag="CANONICAL · Card"
            kicker="The standard bounded surface for one related group of content."
        >
            <Guidance
                what="A bordered, rounded surface with optional title and semantic element."
                when="Use a card to group content that stands on its own in the page flow."
                whenNot="Do not wrap tab content or paged tables that need a connected tab strip."
                sizing={(
                    <>
                        Measured radius: {measured('card-radius')}. Default padding:{' '}
                        {measured('card-padding-default')}; stat cards use{' '}
                        {measured('card-padding-stat')}; phone list cards use{' '}
                        {measured('card-padding-list-phone')}.
                    </>
                )}
                variants="Untitled or titled; section by default, or another semantic element through as."
                doRule="Keep one clear subject in each card and use its title prop for the heading."
                dontRule="Do not nest cards merely to manufacture extra borders or spacing."
            />
            <Markup>{`<Card title="Details">Card content</Card>
<Card as="article">Untitled card</Card>`}</Markup>
            <LiveExample label="Card variants">
                <div style={stackStyle}>
                    <Card title="Details">A titled card with supporting content.</Card>
                    <Card as="article">An untitled article card.</Card>
                </div>
            </LiveExample>
        </Section>
    );
}

function PanelSection() {
    return (
        <Section
            id="panel"
            title="Panel"
            tag="CANONICAL · Panel"
            kicker="The tab-connected surface for a current view or a ruled list."
        >
            <Guidance
                what="A tab panel with optional left and right header metadata."
                when="Use below a TabBar or for list content that owns panel semantics."
                whenNot="Do not use as a generic visual box when Card expresses the content better."
                sizing={(
                    <>
                        Measured radius: {measured('panel-radius')}. Content panels use{' '}
                        {measured('panel-padding-top-content')} top,{' '}
                        {measured('panel-padding-right-content-desktop')} desktop inline, and{' '}
                        {measured('panel-padding-bottom-content-desktop')} desktop bottom padding;
                        list panels use {measured('panel-padding-top-list')}.
                    </>
                )}
                variants="Content or list panel; optional two-sided header; labelled or standalone."
                doRule="Connect labelled panels to their controlling tab with aria-labelledby."
                dontRule="Do not reproduce the border, radius, or header row in route-local markup."
            />
            <Markup>{`<Panel headLeft="Activity" headRight="24 records">
    Panel content
</Panel>`}</Markup>
            <LiveExample label="Panel variants">
                <div style={stackStyle}>
                    <Panel headLeft="Activity" headRight="24 records">
                        A panel with a two-sided header.
                    </Panel>
                    <Panel>A panel without header metadata.</Panel>
                </div>
            </LiveExample>
        </Section>
    );
}

function StatCardSection() {
    return (
        <Section
            id="stat-card"
            title="Stat card"
            tag="CANONICAL · Stat card"
            kicker="A compact card for one prominent network measurement."
        >
            <Guidance
                what="A Card specialization with label, tabular value, and optional supporting line."
                when="Use for a small set of high-value measurements at the top of a page."
                whenNot="Do not use for arbitrary key-value details or long explanatory text."
                sizing={(
                    <>
                        Measured stat-card padding: {measured('card-padding-stat')}; it inherits
                        the measured {measured('card-radius')} card radius.
                    </>
                )}
                variants="Label and value, with or without a short sub value."
                doRule="Keep the value concise and put its unit or comparison in the sub line."
                dontRule="Do not turn every number on a page into a stat card."
            />
            <Markup>{`<StatCard
    label="Block height"
    value="1,234,567"
    sub="12 seconds ago"
/>`}</Markup>
            <LiveExample label="Stat card variants">
                <div style={stackStyle}>
                    <StatCard
                        label="Block height"
                        value="1,234,567"
                        sub="12 seconds ago"
                    />
                    <StatCard label="Transactions" value="98,765" />
                </div>
            </LiveExample>
        </Section>
    );
}

function TabBarSection() {
    return (
        <Section
            id="tab-bar"
            title="Tab bar"
            tag="CANONICAL · Tab bar"
            kicker="Icon-led navigation between peer views of the same record."
        >
            <Guidance
                what="A horizontally scrollable tab list with icons, active state, counts, and More access."
                when="Use to switch among peer panels without leaving the current entity or page."
                whenNot="Do not use for site navigation, one-off actions, or data filters."
                sizing={(
                    <>
                        Measured tab gap: {measured('tab-bar-gap')}; measured outer padding:{' '}
                        {measured('tab-bar-padding')}; the survey requires an icon beside every
                        label: {String(measured('tab-bar-icons'))}.
                    </>
                )}
                variants="Active and inactive tabs, optional counts, zero-count dimming, overflow, and More."
                doRule="Give every tab an icon and wire aria-controls to the matching panel."
                dontRule="Do not remove the active-state border or rely on color alone for selection."
            />
            <Markup>{`<TabBar
    items={[{ id: 'overview', label: 'Overview', icon: LayoutGrid }]}
    value={active}
    onChange={setActive}
    panelId="overview-panel"
/>`}</Markup>
            <LiveExample label="Tab bar states" minHeight={180}>
                <TabBarExample />
            </LiveExample>
        </Section>
    );
}

function MorePanelSection() {
    return (
        <Section
            id="more-panel"
            title="More panel"
            tag="CANONICAL · More panel"
            kicker="The searchable, grouped view of every tab when the strip is crowded."
        >
            <Guidance
                what="A searchable dialog of grouped tab destinations with icons and optional counts."
                when="Use through TabBar's More button when all peer sections need a complete list."
                whenNot="Do not use as a general application menu or a replacement for visible primary tabs."
                sizing="No matching survey rule exists; the component caps at 42rem and becomes one column at 720px."
                variants="Grouped or ungrouped items, current item, counts, and zero-count dimming."
                doRule="Mirror the tab labels, icons, current value, and counts exactly."
                dontRule="Do not add destinations that are absent from the owning tab bar."
            />
            <Markup>{`<MorePanel
    items={items}
    value="overview"
    counts={{ overview: 12, activity: 0 }}
    onChoose={choose}
    onClose={close}
/>`}</Markup>
            <LiveExample label="More panel variants" minHeight={360}>
                <MorePanel
                    items={moreItems}
                    value="overview"
                    counts={{ overview: 12, activity: 0, fees: 4 }}
                    onChoose={() => {}}
                    onClose={() => {}}
                />
            </LiveExample>
        </Section>
    );
}

function SheetRowsSection() {
    return (
        <Section
            id="sheet-rows"
            title="Sheet rows"
            tag="CANONICAL · Sheet rows"
            kicker="Aligned labels and values for compact record details."
        >
            <Guidance
                what="A semantic definition list with consistent label and value columns."
                when="Use for compact metadata and technical facts inside cards or panels."
                whenNot="Do not use for sortable collections, editable forms, or narrative content."
                sizing="No matching survey rule exists; labels occupy up to 38% with a 7rem minimum column."
                variants="Object rows, label-value tuples, and React nodes as values."
                doRule="Use stable keys and concise labels, and let long values wrap."
                dontRule="Do not hand-build repeated div rows or use a table for one record's facts."
            />
            <Markup>{`<SheetRows rows={[
    { key: 'network', label: 'Network', value: 'XChain testnet' },
    ['Status', <strong>Confirmed</strong>],
]} />`}</Markup>
            <LiveExample label="Sheet row variants">
                <Card title="Transaction details">
                    <SheetRows rows={sheetRows} />
                </Card>
            </LiveExample>
        </Section>
    );
}

export default function LayoutSection() {
    return (
        <>
            <CardSection />
            <PanelSection />
            <StatCardSection />
            <TabBarSection />
            <MorePanelSection />
            <SheetRowsSection />
        </>
    );
}
