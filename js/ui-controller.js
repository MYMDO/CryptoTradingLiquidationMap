/**
 * CryptoLiqMap — UI Controller
 * DOM interactions, controls, panels, and live feed management.
 */

import { SYMBOLS, TIMEFRAMES, LEVERAGE_LEVELS, DEFAULTS, COLORS } from './config.js';
import { formatPrice, formatCompact, formatUSD, formatPercent, timeAgo } from './utils.js';

export class UIController {
    constructor() {
        // Cache DOM elements
        this.els = {};
        this._feedItems = [];
        this._maxFeedItems = 100;

        // Callbacks
        this.onSymbolChange = null;
        this.onTimeframeChange = null;
        this.onLeverageChange = null;
        this.onExchangeToggle = null;
        this.onFullscreen = null;

        // Current state
        this.state = {
            symbol: DEFAULTS.symbol,
            timeframe: DEFAULTS.timeframe,
            leverageLevels: [...DEFAULTS.leverageLevels],
            exchanges: { ...DEFAULTS.exchanges },
        };
    }

    /**
     * Initialize UI: populate dropdowns, bind events.
     */
    init() {
        this._cacheElements();
        this._populateSymbolSelect();
        this._populateTimeframes();
        this._populateLeverage();
        this._bindEvents();
        this._loadSettings();

        // Set initial active states
        this._updateActiveTimeframe();
        this._updateActiveLeverage();
    }

    // ─── DOM Cache ────────────────────────────────────────────────

    _cacheElements() {
        this.els = {
            symbolSelect: document.getElementById('symbol-select'),
            symbolIcon: document.getElementById('symbol-icon'),
            symbolName: document.getElementById('symbol-name'),
            symbolDropdown: document.getElementById('symbol-dropdown'),
            timeframeBar: document.getElementById('timeframe-bar'),
            leverageBar: document.getElementById('leverage-bar'),

            // Exchange toggles
            exchangeBinance: document.getElementById('exchange-binance'),
            exchangeBybit: document.getElementById('exchange-bybit'),
            exchangeOkx: document.getElementById('exchange-okx'),

            // Status dots
            statusBinance: document.getElementById('status-binance'),
            statusBybit: document.getElementById('status-bybit'),
            statusOkx: document.getElementById('status-okx'),

            // Stats panel
            statPrice: document.getElementById('stat-price'),
            statChange: document.getElementById('stat-change'),
            statOI: document.getElementById('stat-oi'),
            statVolume: document.getElementById('stat-volume'),
            statLongLiq: document.getElementById('stat-long-liq'),
            statShortLiq: document.getElementById('stat-short-liq'),
            statLongCount: document.getElementById('stat-long-count'),
            statShortCount: document.getElementById('stat-short-count'),
            statLongBar: document.getElementById('stat-long-bar'),
            statShortBar: document.getElementById('stat-short-bar'),
            statMaxLiq: document.getElementById('stat-max-liq'),
            statTotalEvents: document.getElementById('stat-total-events'),

            // Feed
            liquidationFeed: document.getElementById('liquidation-feed'),

            // Fullscreen
            fullscreenBtn: document.getElementById('fullscreen-btn'),

            // Chart container
            chartContainer: document.getElementById('chart-container'),
        };
    }

    // ─── Populate Controls ────────────────────────────────────────

    _populateSymbolSelect() {
        const dropdown = this.els.symbolDropdown;
        if (!dropdown) return;

        dropdown.innerHTML = '';
        for (const sym of SYMBOLS) {
            const item = document.createElement('div');
            item.className = 'dropdown-item';
            item.dataset.symbol = sym.id;
            item.innerHTML = `<span class="dropdown-item-icon">${sym.icon}</span> ${sym.name}`;
            item.addEventListener('click', () => {
                this.state.symbol = sym.id;
                this._updateSymbolDisplay(sym);
                dropdown.classList.remove('active');
                if (this.onSymbolChange) this.onSymbolChange(sym.id);
                this._saveSettings();
            });
            dropdown.appendChild(item);
        }

        // Set initial display
        const initial = SYMBOLS.find(s => s.id === this.state.symbol) || SYMBOLS[0];
        this._updateSymbolDisplay(initial);
    }

    _updateSymbolDisplay(sym) {
        if (this.els.symbolIcon) this.els.symbolIcon.textContent = sym.icon;
        if (this.els.symbolName) this.els.symbolName.textContent = sym.name;

        // Update active in dropdown
        const items = this.els.symbolDropdown?.querySelectorAll('.dropdown-item');
        items?.forEach(item => {
            item.classList.toggle('active', item.dataset.symbol === sym.id);
        });
    }

    _populateTimeframes() {
        const bar = this.els.timeframeBar;
        if (!bar) return;

        bar.innerHTML = '';
        for (const tf of TIMEFRAMES) {
            const btn = document.createElement('button');
            btn.className = 'tf-btn';
            btn.textContent = tf.label;
            btn.dataset.tf = tf.id;
            btn.addEventListener('click', () => {
                this.state.timeframe = tf.id;
                this._updateActiveTimeframe();
                if (this.onTimeframeChange) this.onTimeframeChange(tf.id);
                this._saveSettings();
            });
            bar.appendChild(btn);
        }
    }

    _updateActiveTimeframe() {
        const btns = this.els.timeframeBar?.querySelectorAll('.tf-btn');
        btns?.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tf === this.state.timeframe);
        });
    }

    _populateLeverage() {
        const bar = this.els.leverageBar;
        if (!bar) return;

        bar.innerHTML = '';

        // "All" button
        const allBtn = document.createElement('button');
        allBtn.className = 'lev-btn';
        allBtn.textContent = 'All';
        allBtn.dataset.lev = 'all';
        allBtn.addEventListener('click', () => {
            this.state.leverageLevels = LEVERAGE_LEVELS.map(l => l.value);
            this._updateActiveLeverage();
            if (this.onLeverageChange) this.onLeverageChange(this.state.leverageLevels);
            this._saveSettings();
        });
        bar.appendChild(allBtn);

        for (const lev of LEVERAGE_LEVELS) {
            const btn = document.createElement('button');
            btn.className = 'lev-btn';
            btn.textContent = lev.label;
            btn.dataset.lev = lev.value;
            btn.addEventListener('click', () => {
                const idx = this.state.leverageLevels.indexOf(lev.value);
                if (idx > -1) {
                    this.state.leverageLevels.splice(idx, 1);
                } else {
                    this.state.leverageLevels.push(lev.value);
                }
                this._updateActiveLeverage();
                if (this.onLeverageChange) this.onLeverageChange(this.state.leverageLevels);
                this._saveSettings();
            });
            bar.appendChild(btn);
        }
    }

    _updateActiveLeverage() {
        const btns = this.els.leverageBar?.querySelectorAll('.lev-btn');
        const allActive = this.state.leverageLevels.length === LEVERAGE_LEVELS.length;
        btns?.forEach(btn => {
            if (btn.dataset.lev === 'all') {
                btn.classList.toggle('active', allActive);
            } else {
                btn.classList.toggle('active',
                    this.state.leverageLevels.includes(parseInt(btn.dataset.lev)));
            }
        });
    }

    // ─── Events ───────────────────────────────────────────────────

    _bindEvents() {
        // Symbol dropdown toggle
        this.els.symbolSelect?.addEventListener('click', (e) => {
            e.stopPropagation();
            this.els.symbolDropdown?.classList.toggle('active');
        });

        // Close dropdown on outside click
        document.addEventListener('click', () => {
            this.els.symbolDropdown?.classList.remove('active');
        });

        // Exchange toggles
        const exchangeHandler = (exchange, el) => {
            if (!el) return;
            el.addEventListener('click', () => {
                this.state.exchanges[exchange] = !this.state.exchanges[exchange];
                el.classList.toggle('active', this.state.exchanges[exchange]);
                if (this.onExchangeToggle) this.onExchangeToggle(exchange, this.state.exchanges[exchange]);
                this._saveSettings();
            });
            el.classList.toggle('active', this.state.exchanges[exchange]);
        };
        exchangeHandler('binance', this.els.exchangeBinance);
        exchangeHandler('bybit', this.els.exchangeBybit);
        exchangeHandler('okx', this.els.exchangeOkx);

        // Fullscreen
        this.els.fullscreenBtn?.addEventListener('click', () => {
            if (this.onFullscreen) this.onFullscreen();
        });
    }

    // ─── Status Updates ───────────────────────────────────────────

    /**
     * Update exchange connection status dot.
     * @param {string} exchange
     * @param {string} status — 'connected' | 'connecting' | 'disconnected' | 'error'
     */
    updateConnectionStatus(exchange, status) {
        const dot = this.els[`status${exchange.charAt(0).toUpperCase() + exchange.slice(1)}`];
        if (!dot) return;
        dot.className = `status-dot ${status}`;
        dot.title = `${exchange}: ${status}`;
    }

    /**
     * Update statistics panel.
     * @param {Object} stats
     */
    updateStats(stats) {
        if (this.els.statPrice) {
            const sym = SYMBOLS.find(s => s.id === this.state.symbol);
            const precision = sym ? sym.pricePrecision : 2;
            this.els.statPrice.textContent = '$' + formatPrice(stats.currentPrice, precision);
        }

        if (this.els.statChange && stats.ticker) {
            const change = parseFloat(stats.ticker.priceChangePercent);
            this.els.statChange.textContent = formatPercent(change);
            this.els.statChange.className = `stat-value ${change >= 0 ? 'positive' : 'negative'}`;
        }

        if (this.els.statOI && stats.openInterest) {
            const oiUsd = stats.openInterest.openInterest * stats.currentPrice;
            this.els.statOI.textContent = formatUSD(oiUsd);
        }

        if (this.els.statVolume && stats.ticker) {
            this.els.statVolume.textContent = formatUSD(parseFloat(stats.ticker.quoteVolume));
        }

        if (this.els.statLongLiq) {
            this.els.statLongLiq.textContent = formatUSD(stats.totalLongLiqUsd);
        }
        if (this.els.statShortLiq) {
            this.els.statShortLiq.textContent = formatUSD(stats.totalShortLiqUsd);
        }
        if (this.els.statLongCount) {
            this.els.statLongCount.textContent = stats.longCount;
        }
        if (this.els.statShortCount) {
            this.els.statShortCount.textContent = stats.shortCount;
        }

        // Long/Short ratio bar
        const total = stats.totalLongLiqUsd + stats.totalShortLiqUsd;
        if (total > 0) {
            const longPct = (stats.totalLongLiqUsd / total) * 100;
            if (this.els.statLongBar) this.els.statLongBar.style.width = `${longPct}%`;
            if (this.els.statShortBar) this.els.statShortBar.style.width = `${100 - longPct}%`;
        }

        if (this.els.statMaxLiq) {
            this.els.statMaxLiq.textContent = formatUSD(stats.maxSingleLiq);
        }
        if (this.els.statTotalEvents) {
            this.els.statTotalEvents.textContent = stats.liquidationCount;
        }
    }

    // ─── Liquidation Feed ─────────────────────────────────────────

    /**
     * Add a liquidation event to the live feed.
     * @param {Object} liq
     */
    addFeedItem(liq) {
        const feed = this.els.liquidationFeed;
        if (!feed) return;

        const item = document.createElement('div');
        item.className = `feed-item ${liq.side}`;

        const sideIcon = liq.side === 'long' ? '📉' : '📈';
        const sideLabel = liq.side === 'long' ? 'LONG' : 'SHORT';
        const sym = liq.symbol.replace('USDT', '').replace('-USDT-SWAP', '').replace('_PERP', '');

        item.innerHTML = `
            <div class="feed-item-header">
                <span class="feed-side ${liq.side}">${sideIcon} ${sideLabel}</span>
                <span class="feed-exchange">${liq.exchange}</span>
            </div>
            <div class="feed-item-body">
                <span class="feed-symbol">${sym}</span>
                <span class="feed-value">${formatUSD(liq.usdValue)}</span>
                <span class="feed-price">@${formatPrice(liq.price, 2)}</span>
            </div>
            <div class="feed-time">${timeAgo(liq.timestamp)}</div>
        `;

        // Add with animation
        item.style.opacity = '0';
        item.style.transform = 'translateX(-10px)';
        feed.prepend(item);

        requestAnimationFrame(() => {
            item.style.transition = 'all 0.3s ease';
            item.style.opacity = '1';
            item.style.transform = 'translateX(0)';
        });

        this._feedItems.unshift(item);

        // Remove excess items
        while (this._feedItems.length > this._maxFeedItems) {
            const old = this._feedItems.pop();
            old?.remove();
        }
    }

    // ─── Settings Persistence ─────────────────────────────────────

    _saveSettings() {
        try {
            localStorage.setItem('cryptoliqmap_settings', JSON.stringify(this.state));
        } catch (e) { /* ignore */ }
    }

    _loadSettings() {
        try {
            const saved = localStorage.getItem('cryptoliqmap_settings');
            if (saved) {
                const parsed = JSON.parse(saved);
                this.state = { ...this.state, ...parsed };
            }
        } catch (e) { /* ignore */ }
    }

    /**
     * Destroy.
     */
    destroy() {
        this._feedItems = [];
    }
}
