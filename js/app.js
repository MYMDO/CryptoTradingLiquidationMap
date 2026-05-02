/**
 * CryptoLiqMap — Application Orchestrator
 * Initializes all modules, manages state, coordinates data flow.
 */

import { SYMBOLS, RENDER, DEFAULTS } from './config.js';
import { debounce } from './utils.js';
import { WebSocketManager } from './websocket-manager.js';
import { DataProcessor } from './data-processor.js';
import { HeatmapRenderer } from './heatmap-renderer.js';
import { ChartRenderer } from './chart-renderer.js';
import { UIController } from './ui-controller.js';

class App {
    constructor() {
        /** @type {WebSocketManager} */
        this.wsManager = null;
        /** @type {DataProcessor} */
        this.dataProcessor = null;
        /** @type {HeatmapRenderer} */
        this.heatmapRenderer = null;
        /** @type {ChartRenderer} */
        this.chartRenderer = null;
        /** @type {UIController} */
        this.ui = null;

        this._rafId = null;
        this._lastFrameTime = 0;
        this._isRunning = false;
        this._resizeHandler = null;
        this._tickerInterval = null;
    }

    /**
     * Initialize the application.
     */
    async init() {
        console.log('🔥 CryptoLiqMap v1.0.0 — Initializing...');

        // Initialize UI
        this.ui = new UIController();
        this.ui.init();

        // Initialize data processor
        this.dataProcessor = new DataProcessor();

        // Initialize renderers
        const heatmapCanvas = document.getElementById('heatmap-canvas');
        const chartCanvas = document.getElementById('chart-canvas');

        if (!heatmapCanvas || !chartCanvas) {
            console.error('Canvas elements not found!');
            return;
        }

        this.heatmapRenderer = new HeatmapRenderer(heatmapCanvas);
        this.chartRenderer = new ChartRenderer(chartCanvas);

        // Initialize WebSocket manager
        this.wsManager = new WebSocketManager();

        // Wire up events
        this._bindEvents();

        // Initial sizing
        this._handleResize();

        // Start with default symbol and timeframe
        await this._switchSymbol(this.ui.state.symbol, this.ui.state.timeframe);

        // Start render loop
        this._startRenderLoop();

        // Start ticker refresh
        this._startTickerRefresh();

        console.log('✅ CryptoLiqMap ready');
    }

    // ─── Event Wiring ─────────────────────────────────────────────

    _bindEvents() {
        // UI callbacks
        this.ui.onSymbolChange = (symbol) => this._switchSymbol(symbol, this.ui.state.timeframe);
        this.ui.onTimeframeChange = (tf) => this._switchSymbol(this.ui.state.symbol, tf);
        this.ui.onLeverageChange = (levels) => {
            this.dataProcessor.setLeverageLevels(levels);
        };
        this.ui.onExchangeToggle = (exchange, enabled) => {
            this.wsManager.toggleExchange(exchange, enabled);
        };
        this.ui.onFullscreen = () => this._toggleFullscreen();

        // WebSocket events
        this.wsManager.on('liquidation', (liq) => {
            this.dataProcessor.addLiquidation(liq);
            this.ui.addFeedItem(liq);
        });

        this.wsManager.on('statusChange', ({ exchange, status }) => {
            this.ui.updateConnectionStatus(exchange, status);
        });

        // Data processor events
        this.dataProcessor.on('dataReady', (data) => {
            // Update chart
            this.chartRenderer.updateData(data.klines);

            // Build and set heatmap data
            const heatData = this.dataProcessor.getHeatmapData();
            this.heatmapRenderer.updateData(heatData);
            this.heatmapRenderer.setCurrentPrice(data.currentPrice);

            // Set price precision
            const sym = SYMBOLS.find(s => s.id === this.ui.state.symbol);
            if (sym) {
                this.heatmapRenderer.setPricePrecision(sym.pricePrecision);
                this.chartRenderer.pricePrecision = sym.pricePrecision;
            }

            // Sync viewports
            this.chartRenderer.setViewport(this.heatmapRenderer.viewport);

            // Update stats
            this.ui.updateStats(this.dataProcessor.getStats());
        });

        this.dataProcessor.on('liquidationAdded', () => {
            // Update heatmap data
            const heatData = this.dataProcessor.getHeatmapData();
            this.heatmapRenderer.updateData(heatData);
            this.heatmapRenderer.setCurrentPrice(this.dataProcessor.currentPrice);

            // Update stats
            this.ui.updateStats(this.dataProcessor.getStats());
        });

        this.dataProcessor.on('heatmapUpdated', () => {
            const heatData = this.dataProcessor.getHeatmapData();
            this.heatmapRenderer.updateData(heatData);
        });

        // Window resize
        this._resizeHandler = debounce(() => this._handleResize(), 150);
        window.addEventListener('resize', this._resizeHandler);
    }

    // ─── Symbol Switching ─────────────────────────────────────────

    async _switchSymbol(symbol, timeframe) {
        console.log(`📊 Switching to ${symbol} [${timeframe}]`);

        // Reset renderers — force viewport reset on next data update
        this.heatmapRenderer.forceViewportReset();

        // Update chart timeframe
        this.chartRenderer.timeframeId = timeframe;

        // Set leverage levels
        this.dataProcessor.activeLeverage = [...this.ui.state.leverageLevels];

        // Fetch initial data
        await this.dataProcessor.init(symbol, timeframe);

        // Connect WebSockets
        this.wsManager.connect(symbol, this.ui.state.exchanges);
    }

    // ─── Render Loop ──────────────────────────────────────────────

    _startRenderLoop() {
        this._isRunning = true;
        const frameInterval = RENDER.frameInterval;

        const loop = (timestamp) => {
            if (!this._isRunning) return;

            this._rafId = requestAnimationFrame(loop);

            // Throttle to target FPS
            const elapsed = timestamp - this._lastFrameTime;
            if (elapsed < frameInterval) return;
            this._lastFrameTime = timestamp - (elapsed % frameInterval);

            // Sync viewports
            this.chartRenderer.setViewport(this.heatmapRenderer.viewport);

            // Render
            this.heatmapRenderer.render();
            this.chartRenderer.render();
        };

        this._rafId = requestAnimationFrame(loop);
    }

    _stopRenderLoop() {
        this._isRunning = false;
        if (this._rafId) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
    }

    // ─── Ticker Refresh ───────────────────────────────────────────

    _startTickerRefresh() {
        // Periodically refresh ticker + OI data
        this._tickerInterval = setInterval(async () => {
            if (!this.ui.state.symbol) return;
            try {
                const symbol = this.ui.state.symbol;
                const [tickerRes, oiRes] = await Promise.allSettled([
                    fetch(`https://fapi.binance.com/fapi/v1/ticker/24hr?symbol=${symbol}`),
                    fetch(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${symbol}`),
                ]);

                if (tickerRes.status === 'fulfilled' && tickerRes.value.ok) {
                    this.dataProcessor.ticker = await tickerRes.value.json();
                    const price = parseFloat(this.dataProcessor.ticker.lastPrice);
                    if (price > 0) {
                        this.dataProcessor.currentPrice = price;
                        this.heatmapRenderer.setCurrentPrice(price);
                    }
                }

                if (oiRes.status === 'fulfilled' && oiRes.value.ok) {
                    const oi = await oiRes.value.json();
                    this.dataProcessor.openInterest = {
                        openInterest: parseFloat(oi.openInterest),
                        symbol: oi.symbol,
                    };
                }

                this.ui.updateStats(this.dataProcessor.getStats());
            } catch (e) {
                // Silent fail
            }
        }, 5000);
    }

    // ─── Resize ───────────────────────────────────────────────────

    _handleResize() {
        const container = this.ui.els.chartContainer;
        if (!container) return;

        const rect = container.getBoundingClientRect();
        const width = Math.floor(rect.width);
        const height = Math.floor(rect.height);

        if (width > 0 && height > 0) {
            this.heatmapRenderer.resize(width, height);
            this.chartRenderer.resize(width, height);
        }
    }

    // ─── Fullscreen ───────────────────────────────────────────────

    _toggleFullscreen() {
        const container = document.getElementById('app');
        if (!document.fullscreenElement) {
            container?.requestFullscreen?.();
        } else {
            document.exitFullscreen?.();
        }
    }

    // ─── Destroy ──────────────────────────────────────────────────

    destroy() {
        this._stopRenderLoop();
        clearInterval(this._tickerInterval);
        window.removeEventListener('resize', this._resizeHandler);
        this.wsManager?.destroy();
        this.dataProcessor?.destroy();
        this.heatmapRenderer?.destroy();
        this.chartRenderer?.destroy();
        this.ui?.destroy();
    }
}

// ─── Bootstrap ────────────────────────────────────────────────────

const app = new App();
document.addEventListener('DOMContentLoaded', () => {
    app.init().catch(err => {
        console.error('Failed to initialize CryptoLiqMap:', err);
    });
});

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    app.destroy();
});
