// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Select } from '@xchain-wallet/core/ui/Select.jsx';
import {
    actionCell,
    addressCell,
    amountCell,
    blockCell,
    contractCell,
    detailsCell,
    locksCell,
    numberCell,
    textCell,
    timeCell,
    tokenCell,
    viewCell,
} from '../../lists/cells.jsx';
import { ListTab } from '../../lists/ListTab.jsx';
import { LIST_PAGE_SIZES } from '../../lists/listPaging.js';
import { PagingBar } from '../../lists/PagingBar.jsx';
import { DataTable } from '../../parts/DataTable.jsx';
import explorerRules from '../explorerRules.json';
import {
    Guidance, LiveExample, Markup, Section,
} from '../kit.jsx';

export const order = 50;

export const sections = [
    { id: 'data-table', title: 'Data table' },
    { id: 'paging-bar', title: 'Paging bar' },
    { id: 'list-tab', title: 'List tab' },
    { id: 'cell-renderers', title: 'Cell renderers' },
    { id: 'view-button', title: 'View button' },
];

const ruleValues = new Map(explorerRules.rules.map((rule) => [rule.id, rule.value]));
const tableSizing = [
    `Measured table padding: ${ruleValues.get('table-padding')}.`,
    `Measured table font size: ${ruleValues.get('table-font-size')}.`,
    `Measured table border style: ${ruleValues.get('table-border-style')}.`,
].join(' ');
const buttonSizing = [
    `Measured button radius: ${ruleValues.get('button-radius-variants')}.`,
    `Measured button font weight: ${ruleValues.get('button-font-weight-variants')}.`,
].join(' ');

const tableColumns = [
    { key: 'block', label: 'Block' },
    { key: 'action', label: 'Action' },
    { key: 'amount', label: 'Amount', numeric: true },
];

const tableRows = [
    { id: 'action-567', block: '1,234,567', action: 'SEND', amount: '25 XCHAIN' },
    { id: 'action-568', block: '1,234,568', action: 'MINT', amount: '100 XCHAIN' },
];

const listResponse = {
    total: 2,
    data: tableRows,
};

const fixtureClient = {
    read() {
        throw new Error('The style guide list must use its fixture response.');
    },
};

const pageSizeOptions = LIST_PAGE_SIZES.map((size) => ({
    label: String(size),
    value: size,
}));

const cellRow = {
    action: 'SEND',
    action_index: 567,
    amount: '12345.67',
    block_index: 1234567,
    contract_index: 89,
    count: 4321,
    details: { amount: '25', destination: 'tb1qdestination', tick: 'XCHAIN' },
    lock_max_supply: 1,
    lock_mint: 0,
    note: 'Fixture value',
    owner: 'tb1qabcdefghijklmnopqrstuvwx12345678',
    source: 'tb1qsource',
    tick: 'XCHAIN',
    timestamp: 1704067200,
};

function rendererLabel(name, title) {
    return <span data-cell-renderer={name}>{title}</span>;
}

const cellColumns = [
    blockCell(rendererLabel('block', 'Block')),
    timeCell(rendererLabel('time', 'Time')),
    actionCell(rendererLabel('action', 'Action')),
    detailsCell(rendererLabel('details', 'Details')),
    addressCell(rendererLabel('address', 'Address'), 'owner'),
    contractCell(rendererLabel('contract', 'Contract'), 'contract_index'),
    tokenCell(rendererLabel('token', 'Token'), 'tick', 'coin'),
    amountCell(rendererLabel('amount', 'Amount'), 'amount'),
    numberCell(rendererLabel('number', 'Number'), 'count'),
    textCell(rendererLabel('text', 'Text'), 'note'),
    { ...viewCell(), label: rendererLabel('view', 'View') },
    locksCell(rendererLabel('locks', 'Locks')),
];

function TableGuide({ what, when, whenNot, variants, doRule, dontRule, sizing = tableSizing }) {
    return (
        <Guidance
            what={what}
            when={when}
            whenNot={whenNot}
            sizing={sizing}
            variants={variants}
            doRule={doRule}
            dontRule={dontRule}
        />
    );
}

function DataTableSection() {
    return (
        <Section id="data-table" title="Data table" tag="CANONICAL · DataTable">
            <TableGuide
                what="A structured comparison of records in labelled columns."
                when="Use for repeatable records whose fields benefit from scanning across rows."
                whenNot="Do not use for a single record or prose content."
                variants="Column renderers may link, wrap, or right-align numeric values."
                doRule="Keep fixture-independent column labels short and explicit."
                dontRule="Do not add a raw table when DataTable can express the same rows."
            />
            <Markup>{`<DataTable columns={columns} rows={rows} rowKey="id" />`}</Markup>
            <LiveExample label="Data table with fixture rows">
                <div data-style-guide-component="data-table">
                    <DataTable
                        caption="Recent actions"
                        columns={tableColumns}
                        rows={tableRows}
                        rowKey="id"
                    />
                </div>
            </LiveExample>
        </Section>
    );
}

function PagingBarSection() {
    const state = {
        page: 1200,
        pages: 21325,
        hasPrev: true,
        hasNext: true,
    };
    return (
        <Section id="paging-bar" title="Paging bar" tag="CANONICAL · PagingBar">
            <TableGuide
                what="List navigation with first, previous, next, and last chevrons."
                when="Use above and below a result table with more than one page."
                whenNot="Do not show page navigation for an unpaged list."
                variants="Result text may be hidden; rows per page supports 10 through 100."
                doRule="Format page and result counts with thousands separators."
                dontRule="Do not replace the labelled chevrons with ambiguous text links."
            />
            <Markup>{`<PagingBar state={pager} total={total} onPage={setPage} />`}</Markup>
            <LiveExample label="Paging controls and row count">
                <div data-style-guide-component="paging-bar">
                    <PagingBar state={state} total={213250} onPage={() => {}} />
                    <Select
                        label="Rows per page"
                        size="sm"
                        options={pageSizeOptions}
                        defaultValue="10"
                    />
                </div>
            </LiveExample>
        </Section>
    );
}

function ListTabSection() {
    return (
        <Section id="list-tab" title="List tab" tag="CANONICAL · ListTab">
            <TableGuide
                what="A panel that owns list loading, empty, error, table, and paging states."
                when="Use for a table within an entity page tab."
                whenNot="Do not use when the table is the page's primary template."
                variants="Columns may come from the tab registry or be supplied directly."
                doRule="Pass fixture responses in documentation and tests."
                dontRule="Do not make network requests from a style guide example."
            />
            <Markup>{`<ListTab response={fixture} count={2} columns={columns} tab={tab} />`}</Markup>
            <LiveExample label="Response-backed list tab" padded={false}>
                <div data-style-guide-component="list-tab">
                    <ListTab
                        count={2}
                        client={fixtureClient}
                        response={listResponse}
                        columns={tableColumns}
                        params={{ COIN: 'TBTC' }}
                        tab={{ key: 'actions', label: 'Actions' }}
                    />
                </div>
            </LiveExample>
        </Section>
    );
}

function CellRenderersSection() {
    return (
        <Section id="cell-renderers" title="Cell renderers" tag="CANONICAL · cells">
            <TableGuide
                what="The shared vocabulary for blocks, time, actions, details, links, values, and locks."
                when="Use the matching renderer whenever a list column carries that value type."
                whenNot="Do not duplicate formatting or route construction in a page config."
                variants={[
                    'Block, time, action, details, address, contract, token, amount, ',
                    'number, text, view, and locks.',
                ].join('')}
                doRule="Supply the coin in DataTable context so renderer links are scoped correctly."
                dontRule="Do not pre-format fixture values that a renderer is responsible for formatting."
            />
            <Markup>
                {`<DataTable columns={[blockCell('Block'), timeCell('Time'), viewCell()]}`
                    + ` rows={rows} context={{ coin: 'TBTC' }} />`}
            </Markup>
            <LiveExample label="Every list cell renderer">
                <div data-style-guide-component="cell-renderers">
                    <DataTable
                        columns={cellColumns}
                        rows={[cellRow]}
                        rowKey="action_index"
                        context={{ coin: 'TBTC' }}
                    />
                </div>
            </LiveExample>
        </Section>
    );
}

function ViewButtonSection() {
    return (
        <Section id="view-button" title="View button" tag="CANONICAL · viewCell">
            <TableGuide
                what="The compact table action that opens an action or transaction record."
                when="Use as the final column when a row has a canonical detail route."
                whenNot="Do not render it for a row without an action index or transaction hash."
                sizing={buttonSizing}
                variants="Action rows and transaction rows share the same visible View label."
                doRule="Keep the accessible label specific to the destination record."
                dontRule="Do not turn every data cell into an unlabeled action."
            />
            <Markup>{`<DataTable columns={[viewCell()]} rows={[row]} context={{ coin: 'TBTC' }} />`}</Markup>
            <LiveExample label="View action button">
                <div data-style-guide-component="view-button">
                    <DataTable
                        columns={[viewCell()]}
                        rows={[cellRow]}
                        rowKey="action_index"
                        context={{ coin: 'TBTC' }}
                    />
                </div>
            </LiveExample>
        </Section>
    );
}

export default function TablesSection() {
    return (
        <>
            <DataTableSection />
            <PagingBarSection />
            <ListTabSection />
            <CellRenderersSection />
            <ViewButtonSection />
        </>
    );
}
