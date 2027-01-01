// Request-scoped readers inherit from a Database instance. Create every shared
// cache container on the instance so lazy reader guards find the inherited object
// instead of assigning a private cache to the throwaway child reader.
function initSharedCaches(db){
    db._pageReads             = new Map();
    db._pageReadGenerations   = new Map();
    db._requestTip            = {};
    db._totalsCache           = {};
    db._totalsLoads           = {};
    db._blocksTotalCache      = new Map();
    db._blocksTotalLoads      = new Map();
    db._listTotalsCache       = new Map();
    db._listTotalsLoads       = new Map();
    db._feeCache              = {};
    db._priceCache            = {};
    db._priceStaleSince       = {};
    db._priceTableCache       = {};
    db._mempoolCountCache     = {};
    db._mempoolApiCache       = {};
    db._tipStaleCache         = {};
    db._actionDestinationSkip = new Map();
    db._decoderHealthCache    = new Map();
    db._indexerHealthCache    = new Map();
    db.schemaTableMemo        = {};
    db.schemaColumnMemo       = {};
    db.schemaIndexMemo        = {};
    db.tokenDescriptionMemo   = new Map();
    db.tokenBridgeColumnMemo  = {};
    db.attestBatchColumnMemo  = {};
    db.attestBatchProbeWarnedAt = {};
}

module.exports = { initSharedCaches };
