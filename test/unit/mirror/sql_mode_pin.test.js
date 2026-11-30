// GENERATED
'use strict';

const proxyquire = require('proxyquire');
const { expect } = require('chai');

function pinnedDriver(){
    const configs = [];
    return {
        configs,
        createPool(config){
            if(typeof config.initSql !== 'string' ||
               !config.initSql.includes('STRICT_TRANS_TABLES') ||
               config.initSql.includes('NO_BACKSLASH_ESCAPES'))
                throw new Error('createPool config lacks the pinned sql_mode');
            configs.push(config);
            return {};
        }
    };
}

describe('pool sql_mode pin', function(){

    it('pins every indexer and decoder pool', function(){
        const mariadb = pinnedDriver();
        const { resetPoolMaps, setNetworkPools } = require('../../../src/db/connection/pool_setup.js');
        const db = {
            util: { isNull: value => value === null || value === undefined },
            decoderApiUrlFromConfig: () => null
        };
        resetPoolMaps(db);
        setNetworkPools(db, mariadb, {
            mainnet: {
                database: {
                    indexer: {
                        db_host: 'indexer-db', db_port: 3306,
                        user: 'indexer', pass: 'indexer-pass', name: 'indexer'
                    },
                    decoder: {
                        db_host: 'decoder-db', db_port: 3306,
                        user: 'decoder', pass: 'decoder-pass', name: 'decoder'
                    }
                }
            }
        }, 'BTC', 'mainnet');
        expect(mariadb.configs).to.have.length(2);
    });

    it('pins the hub mirror pool', function(){
        const mariadb = pinnedDriver();
        const HubMirrorPool = proxyquire('../../../src/mirror/pool.js', { mariadb });
        new HubMirrorPool({ host: 'mirror-db', port: 3306, user: 'mirror', pass: 'mirror-pass', name: 'mirror' });
        expect(mariadb.configs).to.have.length(1);
    });
});
