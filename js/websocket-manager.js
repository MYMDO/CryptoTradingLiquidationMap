/**
 * CryptoLiqMap — WebSocket Manager
 * Multi-exchange WebSocket connections with auto-reconnect.
 */

import { WS_ENDPOINTS, WS_CONFIG } from './config.js';
import { EventEmitter } from './utils.js';

export class WebSocketManager extends EventEmitter {
    constructor() {
        super();
        /** @type {Map<string, WebSocket>} */
        this.connections = new Map();
        /** @type {Map<string, number>} */
        this.reconnectAttempts = new Map();
        /** @type {Map<string, number>} */
        this.reconnectTimers = new Map();
        /** @type {Map<string, number>} */
        this.heartbeatTimers = new Map();
        /** @type {Map<string, string>} status: 'connecting' | 'connected' | 'disconnected' | 'error' */
        this.status = new Map();
        this._currentSymbol = null;
        this._enabled = { binance: true, bybit: true, okx: true };
    }

    /**
     * Connect to all enabled exchanges for a given symbol.
     * @param {string} symbol — e.g., 'BTCUSDT'
     * @param {Object} enabledExchanges
     */
    connect(symbol, enabledExchanges = { binance: true, bybit: true, okx: true }) {
        this.disconnectAll();
        this._currentSymbol = symbol;
        this._enabled = { ...enabledExchanges };

        if (enabledExchanges.binance) this._connectBinance(symbol);
        if (enabledExchanges.bybit) this._connectBybit(symbol);
        if (enabledExchanges.okx) this._connectOKX(symbol);
    }

    /**
     * Disconnect all connections.
     */
    disconnectAll() {
        for (const [key, ws] of this.connections) {
            ws._intentionalClose = true;
            ws.close();
        }
        this.connections.clear();
        for (const [, timer] of this.reconnectTimers) clearTimeout(timer);
        this.reconnectTimers.clear();
        for (const [, timer] of this.heartbeatTimers) clearInterval(timer);
        this.heartbeatTimers.clear();
        this.reconnectAttempts.clear();
    }

    /**
     * Toggle an exchange on/off.
     * @param {string} exchange
     * @param {boolean} enabled
     */
    toggleExchange(exchange, enabled) {
        this._enabled[exchange] = enabled;
        const key = `${exchange}_liquidation`;

        if (!enabled) {
            const ws = this.connections.get(key);
            if (ws) {
                ws._intentionalClose = true;
                ws.close();
                this.connections.delete(key);
            }
            this._setStatus(exchange, 'disconnected');
        } else if (this._currentSymbol) {
            if (exchange === 'binance') this._connectBinance(this._currentSymbol);
            if (exchange === 'bybit') this._connectBybit(this._currentSymbol);
            if (exchange === 'okx') this._connectOKX(this._currentSymbol);
        }
    }

    /**
     * Get connection status for an exchange.
     * @param {string} exchange
     * @returns {string}
     */
    getStatus(exchange) {
        return this.status.get(exchange) || 'disconnected';
    }

    // ─── Private: Binance ─────────────────────────────────────────

    _connectBinance(symbol) {
        const key = 'binance_liquidation';
        const url = `${WS_ENDPOINTS.binance.base}/${WS_ENDPOINTS.binance.allForceOrder}`;
        this._setStatus('binance', 'connecting');

        const ws = this._createWS(key, url, {
            exchange: 'binance',
            onMessage: (data) => {
                try {
                    const msg = JSON.parse(data);
                    // All-market force order stream returns single event objects
                    if (msg.e === 'forceOrder') {
                        const o = msg.o;
                        this.emit('liquidation', {
                            exchange: 'binance',
                            symbol: o.s,
                            side: o.S === 'BUY' ? 'short' : 'long', // BUY side = short position being liquidated
                            price: parseFloat(o.p),
                            avgPrice: parseFloat(o.ap),
                            quantity: parseFloat(o.q),
                            usdValue: parseFloat(o.ap) * parseFloat(o.q),
                            timestamp: msg.E,
                            tradeTime: o.T,
                        });
                    }
                } catch (e) {
                    console.error('[Binance] Parse error:', e);
                }
            },
        });
    }

    // ─── Private: Bybit ───────────────────────────────────────────

    _connectBybit(symbol) {
        const key = 'bybit_liquidation';
        const url = WS_ENDPOINTS.bybit.base;
        this._setStatus('bybit', 'connecting');

        const ws = this._createWS(key, url, {
            exchange: 'bybit',
            onOpen: (ws) => {
                // Subscribe to all liquidations for the symbol
                const subMsg = {
                    op: 'subscribe',
                    args: [WS_ENDPOINTS.bybit.allLiquidation(symbol)],
                };
                ws.send(JSON.stringify(subMsg));

                // Bybit requires periodic ping
                const hbTimer = setInterval(() => {
                    if (ws.readyState === WebSocket.OPEN) {
                        ws.send(JSON.stringify({ op: 'ping' }));
                    }
                }, WS_CONFIG.heartbeatInterval);
                this.heartbeatTimers.set(key, hbTimer);
            },
            onMessage: (data) => {
                try {
                    const msg = JSON.parse(data);
                    if (msg.topic && msg.topic.startsWith('allLiquidation') && msg.data) {
                        const d = msg.data;
                        const qty = parseFloat(d.size);
                        const price = parseFloat(d.price);
                        this.emit('liquidation', {
                            exchange: 'bybit',
                            symbol: d.symbol,
                            side: d.side === 'Buy' ? 'short' : 'long',
                            price: price,
                            avgPrice: price,
                            quantity: qty,
                            usdValue: price * qty,
                            timestamp: d.updatedTime || Date.now(),
                        });
                    }
                } catch (e) {
                    console.error('[Bybit] Parse error:', e);
                }
            },
        });
    }

    // ─── Private: OKX ─────────────────────────────────────────────

    _connectOKX(symbol) {
        const key = 'okx_liquidation';
        const url = WS_ENDPOINTS.okx.base;
        this._setStatus('okx', 'connecting');

        // OKX uses different symbol format: BTC-USDT-SWAP
        const okxSymbol = symbol.replace('USDT', '-USDT-SWAP');

        const ws = this._createWS(key, url, {
            exchange: 'okx',
            onOpen: (ws) => {
                const subMsg = {
                    op: 'subscribe',
                    args: [{
                        channel: WS_ENDPOINTS.okx.liquidationOrders,
                        instType: 'SWAP',
                        instFamily: symbol.replace('USDT', '-USDT'),
                    }],
                };
                ws.send(JSON.stringify(subMsg));
            },
            onMessage: (data) => {
                try {
                    const msg = JSON.parse(data);
                    if (msg.data && Array.isArray(msg.data)) {
                        for (const item of msg.data) {
                            if (item.details && Array.isArray(item.details)) {
                                for (const d of item.details) {
                                    const qty = parseFloat(d.sz) || 0;
                                    const price = parseFloat(d.bkPx) || 0;
                                    if (price > 0 && qty > 0) {
                                        this.emit('liquidation', {
                                            exchange: 'okx',
                                            symbol: item.instId,
                                            side: d.side === 'buy' ? 'short' : 'long',
                                            price: price,
                                            avgPrice: price,
                                            quantity: qty,
                                            usdValue: price * qty,
                                            timestamp: parseInt(d.ts) || Date.now(),
                                        });
                                    }
                                }
                            }
                        }
                    }
                } catch (e) {
                    console.error('[OKX] Parse error:', e);
                }
            },
        });
    }

    // ─── Private: Core WS Factory ─────────────────────────────────

    _createWS(key, url, { exchange, onOpen, onMessage }) {
        // Clean up existing connection
        const existing = this.connections.get(key);
        if (existing) {
            existing._intentionalClose = true;
            existing.close();
        }

        let ws;
        try {
            ws = new WebSocket(url);
        } catch (e) {
            console.error(`[${exchange}] WebSocket creation failed:`, e);
            this._setStatus(exchange, 'error');
            return null;
        }

        ws._intentionalClose = false;
        this.connections.set(key, ws);

        const timeout = setTimeout(() => {
            if (ws.readyState !== WebSocket.OPEN) {
                console.warn(`[${exchange}] Connection timeout`);
                ws.close();
            }
        }, WS_CONFIG.connectionTimeout);

        ws.onopen = () => {
            clearTimeout(timeout);
            console.log(`[${exchange}] Connected`);
            this.reconnectAttempts.set(key, 0);
            this._setStatus(exchange, 'connected');
            if (onOpen) onOpen(ws);
        };

        ws.onmessage = (event) => {
            if (onMessage) onMessage(event.data);
        };

        ws.onerror = (err) => {
            console.error(`[${exchange}] WebSocket error`);
            this._setStatus(exchange, 'error');
        };

        ws.onclose = (event) => {
            clearTimeout(timeout);
            const hbTimer = this.heartbeatTimers.get(key);
            if (hbTimer) {
                clearInterval(hbTimer);
                this.heartbeatTimers.delete(key);
            }

            if (ws._intentionalClose) {
                this._setStatus(exchange, 'disconnected');
                return;
            }

            console.warn(`[${exchange}] Disconnected (code: ${event.code}). Reconnecting...`);
            this._setStatus(exchange, 'connecting');
            this._scheduleReconnect(key, url, { exchange, onOpen, onMessage });
        };

        return ws;
    }

    _scheduleReconnect(key, url, opts) {
        const attempts = (this.reconnectAttempts.get(key) || 0) + 1;
        this.reconnectAttempts.set(key, attempts);

        const delay = Math.min(
            WS_CONFIG.reconnectBaseDelay * Math.pow(WS_CONFIG.reconnectBackoffMultiplier, attempts - 1),
            WS_CONFIG.reconnectMaxDelay
        );

        console.log(`[${opts.exchange}] Reconnecting in ${(delay / 1000).toFixed(1)}s (attempt ${attempts})`);

        const timer = setTimeout(() => {
            if (this._enabled[opts.exchange]) {
                this._createWS(key, url, opts);
            }
        }, delay);

        this.reconnectTimers.set(key, timer);
    }

    _setStatus(exchange, status) {
        this.status.set(exchange, status);
        this.emit('statusChange', { exchange, status });
    }

    /**
     * Destroy manager and clean up everything.
     */
    destroy() {
        this.disconnectAll();
        this.removeAllListeners();
    }
}
