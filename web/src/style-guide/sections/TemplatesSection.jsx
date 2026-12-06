// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { FileText, List } from 'lucide-react';
import { DetailPage } from '../../templates/DetailPage.jsx';
import { ListPage } from '../../templates/ListPage.jsx';
import { StaticPage } from '../../templates/StaticPage.jsx';
import { ViewContext, WidthTriptych } from '../frames.jsx';
import {
    Guidance, LiveExample, Markup, Section,
} from '../kit.jsx';

export const order = 20;

export const sections = [
    { id: 'list-page', title: 'List page' },
    { id: 'detail-page', title: 'Detail page' },
    { id: 'static-page', title: 'Static page' },
];

const LIST_CONFIG = {
    path: 'style-guide-list',
    endpoint: 'fixture-list',
    icon: List,
    title: 'Recent activity',
    columns: [
        { label: 'Block', field: 'block', numeric: true },
        { label: 'Action', field: 'action' },
        { label: 'Status', field: 'status' },
    ],
};

const LIST_CLIENT = {
    read: () => Promise.resolve({
        total: 3,
        data: [
            { id: 'activity-1', block: '163736', action: 'Send', status: 'Confirmed' },
            { id: 'activity-2', block: '163735', action: 'Issue', status: 'Confirmed' },
            { id: 'activity-3', block: '163734', action: 'Order', status: 'Pending' },
        ],
    }),
};

const DETAIL_CONFIG = {
    type: 'style-guide-detail',
    endpoint: 'fixture-detail',
    params: (query) => ({ RECORD: query }),
    header: (data) => ({
        icon: FileText,
        title: data.title,
        sub: 'Transaction detail',
        left: [
            { label: 'Status', value: data.status },
            { label: 'Block', value: data.block },
        ],
        right: [
            { label: 'Source', value: data.source },
            { label: 'Fee', value: data.fee },
        ],
    }),
    tabs: [{
        key: 'events',
        label: 'Events',
        icon: List,
        endpoint: 'fixture-events',
        columns: [
            { label: 'Event', key: 'event', icon: List },
            { label: 'Value', key: 'value', icon: FileText },
        ],
    }],
};

const DETAIL_CLIENT = {
    read: (endpoint) => Promise.resolve(endpoint === 'fixture-detail' ? {
        title: 'Fixture transaction',
        status: 'Confirmed',
        block: '163736',
        source: 'tb1qfixture',
        fee: '0.00001 TBTC',
    } : {
        total: 2,
        data: [
            { id: 'event-1', event: 'Debit', value: '5 XCHAIN' },
            { id: 'event-2', event: 'Credit', value: '5 XCHAIN' },
        ],
    }),
};

const STATIC_PAGE = {
    title: 'Fixture documentation',
    blocks: [
        {
            type: 'paragraph',
            children: ['Static pages present durable explanatory content in one readable card.'],
        },
        { type: 'heading', level: 2, children: ['Using the explorer'] },
        {
            type: 'paragraph',
            children: ['Choose a chain, search for a record, then follow its related activity.'],
        },
    ],
};

function ListPageExample() {
    return (
        <ListPage
            coin="TBTC"
            network="testnet"
            path="style-guide-list"
            client={LIST_CLIENT}
            pageConfig={LIST_CONFIG}
        />
    );
}

function DetailPageExample() {
    return (
        <DetailPage
            coin="TBTC"
            type="style-guide-detail"
            query="fixture-record"
            client={DETAIL_CLIENT}
            pageConfig={DETAIL_CONFIG}
        />
    );
}

function StaticPageExample() {
    return <StaticPage page={STATIC_PAGE} />;
}

export default function TemplatesSection() {
    return (
        <>
            <Section
                id="list-page"
                title="List page"
                tag="CANONICAL · ListPage"
                kicker="Every routed page uses exactly one template. Use ListPage for a collection of records."
            >
                <Guidance
                    what="The routed template for a titled, paged data collection."
                    when="Use for activity, asset, address, governance, market, and network record lists."
                    whenNot="Do not use for one identified record or for prose-only content."
                    sizing="Measured list pages use 0px horizontal container padding, 16px table text, and 0px panel padding on every edge."
                    variants="The page configuration supplies the title, icon, columns, endpoint, and optional row mapping."
                    doRule="Keep paging, empty, loading, and error states inside the template."
                    dontRule="Do not fetch records in a wrapper or build a second table shell around the template."
                />
                <Markup>
{`<ListPage
    coin={coin}
    network={network}
    path="history"
    client={client}
    pageConfig={pageConfig}
/>`}
                </Markup>
                <WidthTriptych
                    title="List page template"
                    minHeight={360}
                    render={(view) => (
                        <ViewContext.Provider value={view.id}>
                            <LiveExample
                                label="List page template"
                                minHeight={360}
                                padded={false}
                            >
                                <ListPageExample />
                            </LiveExample>
                        </ViewContext.Provider>
                    )}
                />
            </Section>

            <Section
                id="detail-page"
                title="Detail page"
                tag="CANONICAL · DetailPage"
                kicker="Every routed page uses exactly one template. Use DetailPage for one identified record."
            >
                <Guidance
                    what="The routed template for an entity header followed by related record tabs."
                    when="Use for a transaction, block, action, contract, or other record addressed by an identifier."
                    whenNot="Do not use for collections or standalone explanatory copy."
                    sizing="Measured detail mains use 8px top padding and 8px phone or 16px desktop bottom padding; their cards use 16px padding and an 8px radius."
                    variants="The detail configuration supplies parameters, header fields, artwork, actions, and optional tabs."
                    doRule="Keep the identity and primary facts in the shared header model."
                    dontRule="Do not duplicate request, retry, tab, or related-list state outside the template."
                />
                <Markup>
{`<DetailPage
    coin={coin}
    type="transaction"
    query={transactionHash}
    client={client}
    pageConfig={pageConfig}
/>`}
                </Markup>
                <WidthTriptych
                    title="Detail page template"
                    minHeight={430}
                    render={(view) => (
                        <ViewContext.Provider value={view.id}>
                            <LiveExample
                                label="Detail page template"
                                minHeight={430}
                                padded={false}
                            >
                                <DetailPageExample />
                            </LiveExample>
                        </ViewContext.Provider>
                    )}
                />
            </Section>

            <Section
                id="static-page"
                title="Static page"
                tag="CANONICAL · StaticPage"
                kicker="Every routed page uses exactly one template. Use StaticPage for durable prose."
            >
                <Guidance
                    what="The routed template for a title and structured content blocks in one card."
                    when="Use for about, policy, terms, and other prose-first pages."
                    whenNot="Do not use for live record collections or an identified explorer entity."
                    sizing="Measured containers use 0px horizontal padding and 16px base text; default cards use 16px padding and an 8px radius."
                    variants="Fixture blocks can contain headings, paragraphs, ordered lists, links, strong text, and images."
                    doRule="Convert trusted static source content to the supported block model before rendering."
                    dontRule="Do not inject HTML or fetch page copy while the section renders."
                />
                <Markup>
{`<StaticPage
    page={{
        title: 'About',
        blocks: [{ type: 'paragraph', children: ['About the explorer.'] }],
    }}
/>`}
                </Markup>
                <WidthTriptych
                    title="Static page template"
                    minHeight={300}
                    render={(view) => (
                        <ViewContext.Provider value={view.id}>
                            <LiveExample
                                label="Static page template"
                                minHeight={300}
                                padded={false}
                            >
                                <StaticPageExample />
                            </LiveExample>
                        </ViewContext.Provider>
                    )}
                />
            </Section>
        </>
    );
}
