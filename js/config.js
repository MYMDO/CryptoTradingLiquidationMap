/**
 * CryptoLiqMap — Configuration Constants
 * All exchange endpoints, symbols, timeframes, and visual settings.
 */

export const APP_NAME = 'CryptoLiqMap';
export const APP_VERSION = '1.0.0';

// ─── Exchange REST Endpoints ──────────────────────────────────────
export const REST_ENDPOINTS = {
    binance: {
        base: 'https://fapi.binance.com',
        klines: '/fapi/v1/klines',
        ticker24h: '/fapi/v1/ticker/24hr',
        openInterest: '/fapi/v1/openInterest',
        openInterestHist: '/futures/data/openInterestHist',
        forceOrders: '/fapi/v1/allForceOrders',
        exchangeInfo: '/fapi/v1/exchangeInfo',
    },
};

// ─── Exchange WebSocket Endpoints ─────────────────────────────────
export const WS_ENDPOINTS = {
    binance: {
        base: 'wss://fstream.binance.com/market/ws',
        allForceOrder: '!forceOrder@arr',
        forceOrder: (symbol) => `${symbol.toLowerCase()}@forceOrder`,
        kline: (symbol, interval) => `${symbol.toLowerCase()}@kline_${interval}`,
        aggTrade: (symbol) => `${symbol.toLowerCase()}@aggTrade`,
    },
    bybit: {
        base: 'wss://stream.bybit.com/v5/public/linear',
        allLiquidation: (symbol) => `allLiquidation.${symbol}`,
    },
    okx: {
        base: 'wss://ws.okx.com:8443/ws/v5/public',
        liquidationOrders: 'liquidation-orders',
    },
};

// ─── Supported Symbols ────────────────────────────────────────────
export const SYMBOLS = [
    { id: 'BTCUSDT', name: 'BTC/USDT', icon: '₿', pricePrecision: 1, bucketSize: 50 },
    { id: 'ETHUSDT', name: 'ETH/USDT', icon: 'Ξ', pricePrecision: 2, bucketSize: 5 },
    { id: 'SOLUSDT', name: 'SOL/USDT', icon: '◎', pricePrecision: 3, bucketSize: 0.5 },
    { id: 'BNBUSDT', name: 'BNB/USDT', icon: '◆', pricePrecision: 2, bucketSize: 1 },
    { id: 'XRPUSDT', name: 'XRP/USDT', icon: '✕', pricePrecision: 4, bucketSize: 0.005 },
    { id: 'DOGEUSDT', name: 'DOGE/USDT', icon: 'Ð', pricePrecision: 5, bucketSize: 0.002 },
    { id: 'ADAUSDT', name: 'ADA/USDT', icon: '₳', pricePrecision: 4, bucketSize: 0.005 },
    { id: 'AVAXUSDT', name: 'AVAX/USDT', icon: '▲', pricePrecision: 3, bucketSize: 0.2 },
    { id: 'DOTUSDT', name: 'DOT/USDT', icon: '●', pricePrecision: 3, bucketSize: 0.05 },
    { id: 'LINKUSDT', name: 'LINK/USDT', icon: '⬡', pricePrecision: 3, bucketSize: 0.1 },
    { id: 'LTCUSDT', name: 'LTC/USDT', icon: 'Ł', pricePrecision: 2, bucketSize: 0.5 },
    { id: 'MATICUSDT', name: 'MATIC/USDT', icon: '⬟', pricePrecision: 4, bucketSize: 0.002 },
    { id: 'SUIUSDT', name: 'SUI/USDT', icon: '💧', pricePrecision: 4, bucketSize: 0.02 },
    { id: 'ARUSDT', name: 'AR/USDT', icon: '∞', pricePrecision: 3, bucketSize: 0.1 },
    { id: 'OPUSDT', name: 'OP/USDT', icon: '⊙', pricePrecision: 4, bucketSize: 0.01 },
    { id: 'ARBUSDT', name: 'ARB/USDT', icon: '⟐', pricePrecision: 4, bucketSize: 0.005 },
    { id: 'NEARUSDT', name: 'NEAR/USDT', icon: 'Ⓝ', pricePrecision: 3, bucketSize: 0.05 },
    { id: 'APTUSDT', name: 'APT/USDT', icon: '◈', pricePrecision: 3, bucketSize: 0.05 },
    { id: 'WIFUSDT', name: 'WIF/USDT', icon: '🐕', pricePrecision: 4, bucketSize: 0.01 },
    { id: 'PEPEUSDT', name: 'PEPE/USDT', icon: '🐸', pricePrecision: 7, bucketSize: 0.0000005 },
];

// ─── Timeframes ───────────────────────────────────────────────────
export const TIMEFRAMES = [
    { id: '1m', label: '1m', ms: 60000, klineLimit: 200 },
    { id: '5m', label: '5m', ms: 300000, klineLimit: 200 },
    { id: '15m', label: '15m', ms: 900000, klineLimit: 200 },
    { id: '1h', label: '1H', ms: 3600000, klineLimit: 200 },
    { id: '4h', label: '4H', ms: 14400000, klineLimit: 200 },
    { id: '1d', label: '1D', ms: 86400000, klineLimit: 120 },
];

// ─── Leverage Levels ──────────────────────────────────────────────
export const LEVERAGE_LEVELS = [
    { value: 10, label: '10x', color: '#6366f1' },
    { value: 25, label: '25x', color: '#8b5cf6' },
    { value: 50, label: '50x', color: '#a855f7' },
    { value: 75, label: '75x', color: '#d946ef' },
    { value: 100, label: '100x', color: '#ec4899' },
    { value: 125, label: '125x', color: '#f43f5e' },
];

// ─── Heatmap Color Gradient ──────────────────────────────────────
// Intensity scale from 0 (empty) to 1 (maximum liquidation volume)
export const HEATMAP_GRADIENT = [
    { stop: 0.0, color: [10, 10, 26, 0] },          // transparent
    { stop: 0.02, color: [20, 18, 55, 0.05] },       // barely visible indigo
    { stop: 0.06, color: [30, 27, 75, 0.12] },       // faint indigo
    { stop: 0.12, color: [55, 48, 163, 0.2] },       // indigo
    { stop: 0.22, color: [37, 99, 235, 0.32] },      // blue
    { stop: 0.35, color: [8, 145, 178, 0.42] },      // cyan
    { stop: 0.50, color: [22, 163, 74, 0.52] },      // green
    { stop: 0.65, color: [202, 138, 4, 0.62] },      // yellow
    { stop: 0.80, color: [234, 88, 12, 0.75] },      // orange
    { stop: 0.92, color: [220, 38, 38, 0.88] },      // red
    { stop: 1.0, color: [255, 255, 100, 1.0] },      // white-yellow hotspot
];

// ─── Chart Colors ─────────────────────────────────────────────────
export const COLORS = {
    bg: '#0a0a1a',
    bgPanel: 'rgba(15, 15, 35, 0.85)',
    bgPanelSolid: '#0f0f23',
    border: 'rgba(139, 92, 246, 0.2)',
    borderHover: 'rgba(139, 92, 246, 0.5)',
    accentPrimary: '#8b5cf6',
    accentSecondary: '#06b6d4',
    textPrimary: '#e2e8f0',
    textSecondary: '#94a3b8',
    textMuted: '#64748b',
    candleUp: '#22c55e',
    candleDown: '#ef4444',
    candleUpAlpha: 'rgba(34, 197, 94, 0.3)',
    candleDownAlpha: 'rgba(239, 68, 68, 0.3)',
    longColor: '#22c55e',
    shortColor: '#ef4444',
    longBg: 'rgba(34, 197, 94, 0.1)',
    shortBg: 'rgba(239, 68, 68, 0.1)',
    gridLine: 'rgba(148, 163, 184, 0.06)',
    crosshair: 'rgba(148, 163, 184, 0.4)',
    currentPriceLine: '#f59e0b',
    ema20: 'rgba(139, 92, 246, 0.7)',
    ema50: 'rgba(6, 182, 212, 0.7)',
    volumeUp: 'rgba(34, 197, 94, 0.25)',
    volumeDown: 'rgba(239, 68, 68, 0.25)',
};

// ─── Rendering ────────────────────────────────────────────────────
export const RENDER = {
    targetFPS: 30,
    frameInterval: 1000 / 30,
    maxDataPoints: 5000,        // Max liquidation events in memory
    heatmapBuckets: 120,        // Number of price buckets for heatmap
    heatmapTimeBins: 200,       // Number of time bins
    candleBodyMinWidth: 3,
    candleGap: 1,
    volumeHeightRatio: 0.15,    // Volume bar max height as % of chart
    priceAxisWidth: 85,
    timeAxisHeight: 28,
    tooltipPadding: 12,
};

// ─── WebSocket ────────────────────────────────────────────────────
export const WS_CONFIG = {
    reconnectBaseDelay: 1000,
    reconnectMaxDelay: 30000,
    reconnectBackoffMultiplier: 1.5,
    heartbeatInterval: 15000,
    connectionTimeout: 10000,
};

// ─── Default State ────────────────────────────────────────────────
export const DEFAULTS = {
    symbol: 'BTCUSDT',
    timeframe: '15m',
    leverageLevels: [25, 50, 100],
    exchanges: {
        binance: true,
        bybit: true,
        okx: true,
    },
};
