/**
 * CryptoLiqMap — Chart Renderer
 * Candlestick chart overlay with volume bars and EMAs.
 */

import { COLORS, RENDER } from './config.js';
import { calculateEMA, formatPrice, formatTimeAxis, mapRange, generateTicks, formatCompact } from './utils.js';

export class ChartRenderer {
    /**
     * @param {HTMLCanvasElement} canvas
     */
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.dpr = window.devicePixelRatio || 1;

        this.width = 0;
        this.height = 0;

        /** @type {Array} Kline data */
        this.klines = [];
        this.ema20 = [];
        this.ema50 = [];

        this.pricePrecision = 2;
        this.timeframeId = '15m';

        // Viewport
        this.viewport = {
            priceMin: 0,
            priceMax: 0,
            startIndex: 0,
            endIndex: 0,
        };

        // Plot area
        this.plotArea = { x: 0, y: 0, w: 0, h: 0 };
    }

    /**
     * Resize canvas.
     * @param {number} width
     * @param {number} height
     */
    resize(width, height) {
        this.width = width;
        this.height = height;
        this.canvas.width = width * this.dpr;
        this.canvas.height = height * this.dpr;
        this.canvas.style.width = `${width}px`;
        this.canvas.style.height = `${height}px`;
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

        this.plotArea = {
            x: 0,
            y: 0,
            w: width - RENDER.priceAxisWidth,
            h: height - RENDER.timeAxisHeight,
        };
    }

    /**
     * Update kline data.
     * @param {Array} klines
     */
    updateData(klines) {
        this.klines = klines;
        if (klines.length > 0) {
            const closes = klines.map(k => k.close);
            this.ema20 = calculateEMA(closes, 20);
            this.ema50 = calculateEMA(closes, 50);
        }
    }

    /**
     * Set viewport to match heatmap viewport.
     * @param {Object} viewport
     */
    setViewport(viewport) {
        this.viewport.priceMin = viewport.priceMin;
        this.viewport.priceMax = viewport.priceMax;
    }

    /**
     * Render the chart overlay.
     */
    render() {
        const { ctx, width, height, plotArea, klines } = this;
        if (width === 0 || height === 0) return;

        ctx.clearRect(0, 0, width, height);

        if (klines.length === 0) return;

        // Draw volume bars
        this._drawVolume();

        // Draw EMA lines
        this._drawEMA(this.ema50, COLORS.ema50);
        this._drawEMA(this.ema20, COLORS.ema20);

        // Draw candlesticks
        this._drawCandles();

        // Draw time axis
        this._drawTimeAxis();
    }

    // ─── Drawing ──────────────────────────────────────────────────

    _drawCandles() {
        const { ctx, plotArea, klines } = this;
        const candleCount = klines.length;
        if (candleCount === 0) return;

        const totalWidth = plotArea.w;
        const candleWidth = Math.max(RENDER.candleBodyMinWidth,
            (totalWidth / candleCount) - RENDER.candleGap);
        const step = totalWidth / candleCount;

        for (let i = 0; i < candleCount; i++) {
            const k = klines[i];
            const x = plotArea.x + i * step + step / 2;
            const isUp = k.close >= k.open;

            const bodyTop = this._priceToY(isUp ? k.close : k.open);
            const bodyBottom = this._priceToY(isUp ? k.open : k.close);
            const bodyHeight = Math.max(1, bodyBottom - bodyTop);
            const wickTop = this._priceToY(k.high);
            const wickBottom = this._priceToY(k.low);

            // Wick
            ctx.strokeStyle = isUp ? COLORS.candleUp : COLORS.candleDown;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x, wickTop);
            ctx.lineTo(x, wickBottom);
            ctx.stroke();

            // Body
            const halfBody = Math.max(1, candleWidth / 2);
            ctx.fillStyle = isUp ? COLORS.candleUpAlpha : COLORS.candleDownAlpha;
            ctx.strokeStyle = isUp ? COLORS.candleUp : COLORS.candleDown;
            ctx.lineWidth = 1;

            ctx.fillRect(x - halfBody, bodyTop, candleWidth, bodyHeight);
            ctx.strokeRect(x - halfBody, bodyTop, candleWidth, bodyHeight);
        }
    }

    _drawVolume() {
        const { ctx, plotArea, klines } = this;
        const candleCount = klines.length;
        if (candleCount === 0) return;

        // Find max volume
        let maxVol = 0;
        for (const k of klines) {
            if (k.volume > maxVol) maxVol = k.volume;
        }
        if (maxVol === 0) return;

        const totalWidth = plotArea.w;
        const step = totalWidth / candleCount;
        const barWidth = Math.max(2, step - RENDER.candleGap);
        const maxBarHeight = plotArea.h * RENDER.volumeHeightRatio;
        const barBottom = plotArea.y + plotArea.h;

        for (let i = 0; i < candleCount; i++) {
            const k = klines[i];
            const x = plotArea.x + i * step + step / 2;
            const isUp = k.close >= k.open;
            const barHeight = (k.volume / maxVol) * maxBarHeight;

            ctx.fillStyle = isUp ? COLORS.volumeUp : COLORS.volumeDown;
            ctx.fillRect(x - barWidth / 2, barBottom - barHeight, barWidth, barHeight);
        }
    }

    _drawEMA(emaData, color) {
        const { ctx, plotArea, klines } = this;
        if (emaData.length < 2) return;

        const candleCount = klines.length;
        const step = plotArea.w / candleCount;

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();

        let started = false;
        for (let i = 0; i < emaData.length; i++) {
            const x = plotArea.x + i * step + step / 2;
            const y = this._priceToY(emaData[i]);
            if (y < plotArea.y || y > plotArea.y + plotArea.h) {
                started = false;
                continue;
            }
            if (!started) {
                ctx.moveTo(x, y);
                started = true;
            } else {
                ctx.lineTo(x, y);
            }
        }
        ctx.stroke();
    }

    _drawTimeAxis() {
        const { ctx, plotArea, klines } = this;
        const axisY = plotArea.y + plotArea.h;

        // Background
        ctx.fillStyle = COLORS.bgPanelSolid;
        ctx.fillRect(0, axisY, this.width, RENDER.timeAxisHeight);

        // Border
        ctx.strokeStyle = COLORS.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, axisY);
        ctx.lineTo(this.width, axisY);
        ctx.stroke();

        if (klines.length === 0) return;

        // Time labels
        const candleCount = klines.length;
        const step = plotArea.w / candleCount;
        const labelInterval = Math.max(1, Math.floor(candleCount / 8));

        ctx.fillStyle = COLORS.textMuted;
        ctx.font = '10px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';

        for (let i = 0; i < candleCount; i += labelInterval) {
            const k = klines[i];
            const x = plotArea.x + i * step + step / 2;
            const label = formatTimeAxis(k.openTime, this.timeframeId);
            ctx.fillText(label, x, axisY + 8);
        }
    }

    // ─── Coordinate Transforms ────────────────────────────────────

    _priceToY(price) {
        const { plotArea, viewport } = this;
        return plotArea.y + plotArea.h - mapRange(
            price,
            viewport.priceMin,
            viewport.priceMax,
            0,
            plotArea.h
        );
    }

    /**
     * Destroy.
     */
    destroy() {
        this.klines = [];
        this.ema20 = [];
        this.ema50 = [];
    }
}
