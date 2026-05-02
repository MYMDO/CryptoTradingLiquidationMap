/**
 * CryptoLiqMap — Data Processor
 * Normalizes, aggregates, and buckets liquidation data.
 * Calculates estimated liquidation levels based on price + leverage.
 */

import { REST_ENDPOINTS, LEVERAGE_LEVELS, RENDER, SYMBOLS } from './config.js';
import { EventEmitter } from './utils.js';

export class DataProcessor extends EventEmitter {
    constructor() {
        super();
        /** @type {string} */
        this.symbol = '';
        /** @type {Object} symbol config from SYMBOLS */
        this.symbolConfig = null;
        /** @type {Array} Raw liquidation events */
        this.liquidations = [];
        /** @type {Array} Kline (OHLCV) data */
        this.klines = [];
        /** @type {Object|null} 24h ticker */
        this.ticker = null;
        /** @type {number|null} Current open interest */
        this.openInterest = null;
        /** @type {number} Current price */
        this.currentPrice = 0;
        /** @type {Object} Aggregated stats */
        this.stats = {
            totalLongLiqUsd: 0,
            totalShortLiqUsd: 0,
            longCount: 0,
            shortCount: 0,
            maxSingleLiq: 0,
        };
        /** @type {Map<string, number>} Heatmap matrix: key = `${timeBin}_${priceBucket}` → value = usd volume */
        this.heatmapMatrix = new Map();
        /** @type {Map<string, {long: number, short: number}>} Detailed per-bucket with side info */
        this.heatmapDetails = new Map();
        /** @type {number} */
        this.heatmapMaxValue = 0;
        /** @type {number[]} Active leverage levels */
        this.activeLeverage = [25, 50, 100];
        /** @type {Object} Price range for the heatmap */
        this.priceRange = { min: 0, max: 0 };
        /** @type {Object} Time range for the heatmap */
        this.timeRange = { min: 0, max: 0 };
        /** @type {number} Bucket size for price aggregation */
        this.bucketSize = 50;
        this._fetchController = null;
    }

    /**
     * Initialize for a specific symbol and timeframe.
     * @param {string} symbol
     * @param {string} timeframe
     */
    async init(symbol, timeframe) {
        // Cancel any pending fetches
        if (this._fetchController) this._fetchController.abort();
        this._fetchController = new AbortController();

        this.symbol = symbol;
        this.symbolConfig = SYMBOLS.find(s => s.id === symbol) || SYMBOLS[0];
        this.bucketSize = this.symbolConfig.bucketSize;
        this.liquidations = [];
        this.heatmapMatrix.clear();
        this.heatmapDetails.clear();
        this.heatmapMaxValue = 0;
        this._resetStats();

        const signal = this._fetchController.signal;

        try {
            // Fetch data in parallel
            const [klines, ticker, oi] = await Promise.allSettled([
                this._fetchKlines(symbol, timeframe, signal),
                this._fetchTicker(symbol, signal),
                this._fetchOpenInterest(symbol, signal),
            ]);

            if (klines.status === 'fulfilled' && klines.value) {
                this.klines = klines.value;
                if (this.klines.length > 0) {
                    const last = this.klines[this.klines.length - 1];
                    this.currentPrice = last.close;
                }
            }

            if (ticker.status === 'fulfilled' && ticker.value) {
                this.ticker = ticker.value;
                if (this.ticker.lastPrice) {
                    this.currentPrice = parseFloat(this.ticker.lastPrice);
                }
            }

            if (oi.status === 'fulfilled' && oi.value) {
                this.openInterest = oi.value;
            }

            // Calculate price range from klines
            this._calculatePriceRange();
            // Build estimated liquidation levels
            this._buildEstimatedLevels();

            this.emit('dataReady', {
                klines: this.klines,
                ticker: this.ticker,
                openInterest: this.openInterest,
                currentPrice: this.currentPrice,
            });
        } catch (e) {
            if (e.name !== 'AbortError') {
                console.error('[DataProcessor] Init error:', e);
            }
        }
    }

    /**
     * Add a real-time liquidation event.
     * @param {Object} liq — normalized liquidation event
     */
    addLiquidation(liq) {
        // Filter: only process liquidations for the current symbol
        const liqSymbol = liq.symbol.replace('-', '').replace('_PERP', '').replace('-SWAP', '');
        if (liqSymbol !== this.symbol) return;

        this.liquidations.push(liq);

        // Keep memory bounded
        if (this.liquidations.length > RENDER.maxDataPoints) {
            this.liquidations = this.liquidations.slice(-Math.floor(RENDER.maxDataPoints * 0.8));
        }

        // Update stats
        if (liq.side === 'long') {
            this.stats.totalLongLiqUsd += liq.usdValue;
            this.stats.longCount++;
        } else {
            this.stats.totalShortLiqUsd += liq.usdValue;
            this.stats.shortCount++;
        }
        if (liq.usdValue > this.stats.maxSingleLiq) {
            this.stats.maxSingleLiq = liq.usdValue;
        }

        // Add to heatmap matrix
        this._addToHeatmap(liq);

        // Update current price from liquidation
        if (liq.avgPrice > 0) {
            this.currentPrice = liq.avgPrice;
        }

        this.emit('liquidationAdded', liq);
    }

    /**
     * Update the kline data with a new candle (from WS or polling).
     * @param {Object} candle
     */
    updateCandle(candle) {
        if (this.klines.length === 0) return;
        const last = this.klines[this.klines.length - 1];
        if (candle.openTime === last.openTime) {
            // Update existing candle
            this.klines[this.klines.length - 1] = { ...last, ...candle };
        } else if (candle.openTime > last.openTime) {
            // New candle
            this.klines.push(candle);
        }
        this.currentPrice = candle.close;
        this._calculatePriceRange();
    }

    /**
     * Set active leverage levels for heatmap.
     * @param {number[]} levels
     */
    setLeverageLevels(levels) {
        this.activeLeverage = levels;
        this._rebuildHeatmap();
    }

    /**
     * Get the heatmap data for rendering.
     * @returns {Object}
     */
    getHeatmapData() {
        return {
            matrix: this.heatmapMatrix,
            details: this.heatmapDetails,
            maxValue: this.heatmapMaxValue,
            priceRange: this.priceRange,
            timeRange: this.timeRange,
            bucketSize: this.bucketSize,
        };
    }

    /**
     * Get current stats.
     * @returns {Object}
     */
    getStats() {
        return {
            ...this.stats,
            currentPrice: this.currentPrice,
            ticker: this.ticker,
            openInterest: this.openInterest,
            liquidationCount: this.liquidations.length,
        };
    }

    /**
     * Get recent liquidations for the feed.
     * @param {number} [limit=50]
     * @returns {Array}
     */
    getRecentLiquidations(limit = 50) {
        return this.liquidations.slice(-limit).reverse();
    }

    // ─── Private Methods ──────────────────────────────────────────

    _resetStats() {
        this.stats = {
            totalLongLiqUsd: 0,
            totalShortLiqUsd: 0,
            longCount: 0,
            shortCount: 0,
            maxSingleLiq: 0,
        };
    }

    _calculatePriceRange() {
        if (this.klines.length === 0) {
            if (this.currentPrice > 0) {
                const spread = this.currentPrice * 0.05;
                this.priceRange = { min: this.currentPrice - spread, max: this.currentPrice + spread };
            }
            return;
        }

        let min = Infinity, max = -Infinity;
        for (const k of this.klines) {
            if (k.low < min) min = k.low;
            if (k.high > max) max = k.high;
        }

        // Add some padding (10%)
        const padding = (max - min) * 0.1;
        this.priceRange = {
            min: min - padding,
            max: max + padding,
        };

        // Time range from klines
        if (this.klines.length > 0) {
            this.timeRange = {
                min: this.klines[0].openTime,
                max: this.klines[this.klines.length - 1].closeTime,
            };
        }
    }

    _buildEstimatedLevels() {
        if (this.klines.length === 0 || this.currentPrice <= 0) return;

        // For each kline candle, estimate where positions opened at that price
        // would be liquidated at various leverage levels
        this.heatmapMatrix.clear();
        this.heatmapDetails.clear();
        this.heatmapMaxValue = 0;

        const priceRange = this.priceRange.max - this.priceRange.min;
        if (priceRange <= 0) return;

        // Calculate total volume for normalization
        let totalVolume = 0;
        for (const kline of this.klines) {
            totalVolume += kline.quoteVolume || (kline.volume * ((kline.open + kline.close) / 2));
        }
        if (totalVolume <= 0) return;

        for (const kline of this.klines) {
            const entryPrice = (kline.open + kline.close + kline.high + kline.low) / 4; // VWAP-like
            const volume = kline.quoteVolume || (kline.volume * entryPrice);
            const volumeRatio = volume / totalVolume;

            for (const lev of this.activeLeverage) {
                const levConfig = LEVERAGE_LEVELS.find(l => l.value === lev);
                if (!levConfig) continue;

                // Long liquidation price: entry * (1 - 1/leverage)
                const longLiqPrice = entryPrice * (1 - 1 / lev);
                // Short liquidation price: entry * (1 + 1/leverage)
                const shortLiqPrice = entryPrice * (1 + 1 / lev);

                // Weight: volume fraction × leverage factor × distance-decay
                // Higher leverage = positions more concentrated near price = stronger clusters
                const leverageFactor = Math.pow(lev / 50, 1.5);

                // Distance from current price — closer clusters are more relevant
                const longDistance = Math.abs(longLiqPrice - this.currentPrice) / priceRange;
                const shortDistance = Math.abs(shortLiqPrice - this.currentPrice) / priceRange;

                // Exponential decay: near-price clusters much stronger
                const longDecay = Math.exp(-longDistance * 2);
                const shortDecay = Math.exp(-shortDistance * 2);

                const longWeight = volumeRatio * leverageFactor * longDecay * volume * 0.00005;
                const shortWeight = volumeRatio * leverageFactor * shortDecay * volume * 0.00005;

                // Add estimated long liquidation levels
                if (longLiqPrice >= this.priceRange.min && longLiqPrice <= this.priceRange.max) {
                    this._addEstimatedLevel(kline.openTime, longLiqPrice, longWeight, 'long');
                }

                // Add estimated short liquidation levels
                if (shortLiqPrice >= this.priceRange.min && shortLiqPrice <= this.priceRange.max) {
                    this._addEstimatedLevel(kline.openTime, shortLiqPrice, shortWeight, 'short');
                }
            }
        }

        // Also add real liquidation events
        for (const liq of this.liquidations) {
            this._addToHeatmap(liq);
        }
    }

    _addEstimatedLevel(timestamp, price, volume, side) {
        const priceBucket = this._priceToBucket(price);
        const key = `${priceBucket}`;

        const current = this.heatmapMatrix.get(key) || 0;
        const newVal = current + volume;
        this.heatmapMatrix.set(key, newVal);

        // Track side details
        const details = this.heatmapDetails.get(key) || { long: 0, short: 0 };
        details[side] += volume;
        this.heatmapDetails.set(key, details);

        if (newVal > this.heatmapMaxValue) {
            this.heatmapMaxValue = newVal;
        }
    }

    _addToHeatmap(liq) {
        if (liq.price <= 0) return;
        const priceBucket = this._priceToBucket(liq.price);
        const key = `${priceBucket}`;

        // Real liquidations are weighted more heavily (10x multiplier)
        const weight = liq.usdValue * 10;

        const current = this.heatmapMatrix.get(key) || 0;
        const newVal = current + weight;
        this.heatmapMatrix.set(key, newVal);

        const details = this.heatmapDetails.get(key) || { long: 0, short: 0 };
        details[liq.side] += weight;
        this.heatmapDetails.set(key, details);

        if (newVal > this.heatmapMaxValue) {
            this.heatmapMaxValue = newVal;
        }
    }

    _priceToBucket(price) {
        return Math.round(price / this.bucketSize) * this.bucketSize;
    }

    _rebuildHeatmap() {
        this._buildEstimatedLevels();
        this.emit('heatmapUpdated');
    }

    // ─── REST API Fetchers ────────────────────────────────────────

    async _fetchKlines(symbol, timeframe, signal) {
        const tf = timeframe || '15m';
        const url = `${REST_ENDPOINTS.binance.base}${REST_ENDPOINTS.binance.klines}?symbol=${symbol}&interval=${tf}&limit=200`;
        try {
            const res = await fetch(url, { signal });
            if (!res.ok) throw new Error(`Klines HTTP ${res.status}`);
            const data = await res.json();
            return data.map(k => ({
                openTime: k[0],
                open: parseFloat(k[1]),
                high: parseFloat(k[2]),
                low: parseFloat(k[3]),
                close: parseFloat(k[4]),
                volume: parseFloat(k[5]),
                closeTime: k[6],
                quoteVolume: parseFloat(k[7]),
                trades: k[8],
                takerBuyVolume: parseFloat(k[9]),
                takerBuyQuoteVolume: parseFloat(k[10]),
            }));
        } catch (e) {
            if (e.name !== 'AbortError') console.error('[DataProcessor] Klines fetch error:', e);
            return [];
        }
    }

    async _fetchTicker(symbol, signal) {
        const url = `${REST_ENDPOINTS.binance.base}${REST_ENDPOINTS.binance.ticker24h}?symbol=${symbol}`;
        try {
            const res = await fetch(url, { signal });
            if (!res.ok) throw new Error(`Ticker HTTP ${res.status}`);
            return await res.json();
        } catch (e) {
            if (e.name !== 'AbortError') console.error('[DataProcessor] Ticker fetch error:', e);
            return null;
        }
    }

    async _fetchOpenInterest(symbol, signal) {
        const url = `${REST_ENDPOINTS.binance.base}${REST_ENDPOINTS.binance.openInterest}?symbol=${symbol}`;
        try {
            const res = await fetch(url, { signal });
            if (!res.ok) throw new Error(`OI HTTP ${res.status}`);
            const data = await res.json();
            return {
                openInterest: parseFloat(data.openInterest),
                symbol: data.symbol,
                time: data.time,
            };
        } catch (e) {
            if (e.name !== 'AbortError') console.error('[DataProcessor] OI fetch error:', e);
            return null;
        }
    }

    /**
     * Destroy and clean up.
     */
    destroy() {
        if (this._fetchController) this._fetchController.abort();
        this.liquidations = [];
        this.klines = [];
        this.heatmapMatrix.clear();
        this.heatmapDetails.clear();
        this.removeAllListeners();
    }
}
