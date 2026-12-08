'use strict';

const { expect } = require('chai');
const { methods } = require('../../../../src/explorer/paging.js');

const util = {
    bcadd: (left, right) => Number(left) + Number(right),
    bcsub: (left, right) => Number(left) - Number(right),
    isInteger: Number.isInteger,
    isNull: (value) => value===null || value===undefined
};
const db = { getMaxMethodResults: () => 100, cursorPagedMethods: [] };

function config(method, { action = null, start = 0, type = 'explorer' } = {}){
    return {
        type,
        data: {
            method,
            query: { start, length: 2 },
            offset: { action, start: true }
        }
    };
}

function send(action_index, leg, extra = {}){
    return {
        action_index, block_index: 500, timestamp: 1_700_000_000,
        source: 'source', tick: 'TOKEN', amount: String(leg),
        destination: `destination-${action_index}-${leg}`, status: 'valid', ...extra
    };
}

function legs(actionIndex, count, extra = {}){
    return Array.from({ length: count }, (_, leg) => send(actionIndex, leg + 1, extra));
}

function page(data, total, options = {}){
    const cfg = config(options.method || 'getSends', options);
    return methods.getPagingDataResults.call({ util, db }, cfg, data, total);
}

describe('legacy multi-row action numbering', function () {
    it('numbers 3, capped 40, and 1-leg SEND actions by action', function () {
        const data = [
            ...legs(30, 3, { legs_total: 3 }),
            ...legs(20, 10, { legs_total: 40 }),
            ...legs(10, 1, { legs_total: 1 })
        ];
        const numbers = page(data, 3).map((row) => row[0]);

        expect(numbers).to.deep.equal([3, 3, 3, ...Array(10).fill(2), 1]);
        expect(numbers.every((number) => number > 0)).to.equal(true);
    });

    it('numbers DESTROY legs with their shared action number', function () {
        const data = legs(9, 2).map(({ destination, ...row }) => row);
        const numbers = page(data, 1, { method: 'getDestroys' }).map((row) => row[0]);

        expect(numbers).to.deep.equal([1, 1]);
    });

    it('keeps a single-row-per-action list byte-identical', function () {
        const data = [{
            action_index: 9, block_index: 500, timestamp: 1_700_000_000,
            source: 'source', fee_preference: 'fast', require_memo: 1,
            dispenser_preference: 2, status: 'valid'
        }];

        expect(JSON.stringify(page(data, 1, { method: 'getAddresses' })))
            .to.equal('[[1,500,1700000000,"source","fast",1,2,1,9]]');
    });

    it('leaves API rows unchanged', function () {
        const data = [...legs(9, 2), ...legs(8, 1)];
        const before = JSON.stringify(data);
        const result = page(data, 2, { type: 'api' });

        expect(JSON.stringify(result)).to.equal(before);
        expect(result[0]).to.equal(data[0]);
    });

    it('keeps first, next, prev, and last numbers continuous', function () {
        const first = page([...legs(60, 2), ...legs(59, 1)], 6);
        const next = page([...legs(58, 3), ...legs(57, 1)], 6, { action: 'next', start: 2 });
        const prev = page([...legs(59, 1), ...legs(60, 2)], 6, { action: 'prev' });
        const last = page([...legs(55, 2), ...legs(56, 1)], 6, { action: 'last', start: 4 });

        expect(first.map((row) => row[0])).to.deep.equal([6, 6, 5]);
        expect(next.map((row) => row[0])).to.deep.equal([4, 4, 4, 3]);
        expect(prev.map((row) => row[0])).to.deep.equal([6, 6, 5]);
        expect(last.map((row) => row[0])).to.deep.equal([2, 1, 1]);
    });
});
