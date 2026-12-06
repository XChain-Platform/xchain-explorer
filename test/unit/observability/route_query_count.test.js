'use strict';

const { expect } = require('chai');
const { runRouteQueryCount } = require('./support/route_query_count.js');

async function countsAtTwoPageSizes(route){
    const small = await runRouteQueryCount(route, 5);
    const large = await runRouteQueryCount(route, 50);
    return { small, large };
}

function expectFlatStatementCount(result){
    expect(result.small.statementCount).to.be.greaterThan(0);
    expect(result.small.statementCount).to.equal(result.large.statementCount);
    expect(result.small.poolStatementCount).to.equal(result.small.statementCount);
    expect(result.large.poolStatementCount).to.equal(result.large.statementCount);
}

describe('route query-count helper', function () {
    it('/BTC/api/blocks keeps reads constant from 5 to 50 rows', async function () {
        expectFlatStatementCount(await countsAtTwoPageSizes('/BTC/api/blocks'));
    });

    it('/BTC/api/tokens keeps reads constant from 5 to 50 rows', async function () {
        expectFlatStatementCount(await countsAtTwoPageSizes('/BTC/api/tokens'));
    });
});
