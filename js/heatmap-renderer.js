/**
 * CryptoLiqMap — Heatmap Renderer
 * High-performance Canvas-based heatmap rendering engine.
 */

import { COLORS, HEATMAP_GRADIENT, RENDER } from './config.js';
import { getGradientColor, formatPrice, formatCompact, mapRange, clamp, generateTicks } from './utils.js';

export class HeatmapRenderer {
    /**
     * @param {HTMLCanvasElement} canvas
     */
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.dpr = window.devicePixelRatio || 1;

        // Dimensions
        this.width = 0;
        this.height = 0;

        // Data references
        /** @type {Map} */
        this.matrix = new Map();
        /** @type {Map} */
        this.details = new Map();
        this.maxValue = 0;
        this.priceRange = { min: 0, max: 0 };
        this.timeRange = { min: 0, max: 0 };
        this.bucketSize = 50;
        this.currentPrice = 0;
        this.pricePrecision = 2;

        // Viewport (for zoom/pan)
        this.viewport = {
            priceMin: 0,
            priceMax: 0,
            timeMin: 0,
            timeMax: 0,
        };

        // Mouse state
        this.mouse = { x: -1, y: -1, hovering: false };
        this.tooltip = null;

        // Layout
        this.plotArea = { x: 0, y: 0, w: 0, h: 0 };

        // Animation
        this._currentPricePhase = 0;

        this._setupEvents();
    }

    /**
     * Resize the canvas.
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

        // Recalculate plot area
        this.plotArea = {
            x: 0,
            y: 0,
            w: width - RENDER.priceAxisWidth,
            h: height - RENDER.timeAxisHeight,
        };
    }

    /**
     * Update heatmap data.
     * @param {Object} data
     */
    updateData(data) {
        this.matrix = data.matrix;
        this.details = data.details;
        this.maxValue = data.maxValue;
        this.priceRange = data.priceRange;
        this.timeRange = data.timeRange;
        this.bucketSize = data.bucketSize;

        // Set viewport to full range if not zoomed or if forceReset is pending
        if (this._forceViewportReset || this.viewport.priceMin === 0 && this.viewport.priceMax === 0) {
            this.resetViewport();
            this._forceViewportReset = false;
        }
    }

    /**
     * Set current price.
     * @param {number} price
     */
    setCurrentPrice(price) {
        this.currentPrice = price;
    }

    /**
     * Set price precision.
     * @param {number} precision
     */
    setPricePrecision(precision) {
        this.pricePrecision = precision;
    }

    /**
     * Reset viewport to show full data range.
     */
    resetViewport() {
        this.viewport = {
            priceMin: this.priceRange.min,
            priceMax: this.priceRange.max,
            timeMin: this.timeRange.min,
            timeMax: this.timeRange.max,
        };
    }

    /**
     * Force viewport reset on next data update (for symbol switching).
     */
    forceViewportReset() {
        this._forceViewportReset = true;
        this.viewport = { priceMin: 0, priceMax: 0, timeMin: 0, timeMax: 0 };
    }

    /**
     * Render a complete frame.
     */
    render() {
        const { ctx, width, height, plotArea } = this;
        if (width === 0 || height === 0) return;

        // Clear
        ctx.clearRect(0, 0, width, height);

        // Background
        ctx.fillStyle = COLORS.bg;
        ctx.fillRect(0, 0, width, height);

        if (this.matrix.size === 0) {
            this._drawEmptyState();
            return;
        }

        // Draw grid
        this._drawGrid();

        // Draw heatmap cells
        this._drawHeatmap();

        // Draw current price line
        this._drawCurrentPriceLine();

        // Draw price axis
        this._drawPriceAxis();

        // Draw crosshair & tooltip
        if (this.mouse.hovering) {
            this._drawCrosshair();
        }

        // Animate
        this._currentPricePhase += 0.03;
    }

    // ─── Drawing Methods ──────────────────────────────────────────

    _drawEmptyState() {
        const { ctx, width, height } = this;
        ctx.fillStyle = COLORS.textMuted;
        ctx.font = '14px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Loading liquidation data...', width / 2, height / 2 - 10);
        ctx.font = '12px Inter, sans-serif';
        ctx.fillText('Connecting to exchanges', width / 2, height / 2 + 15);
    }

    _drawGrid() {
        const { ctx, plotArea, viewport } = this;
        const { x, y, w, h } = plotArea;

        // Horizontal grid lines (price levels)
        const priceTicks = generateTicks(viewport.priceMin, viewport.priceMax, 12);
        ctx.strokeStyle = COLORS.gridLine;
        ctx.lineWidth = 1;

        for (const tick of priceTicks) {
            const py = this._priceToY(tick);
            if (py < y || py > y + h) continue;
            ctx.beginPath();
            ctx.moveTo(x, py);
            ctx.lineTo(x + w, py);
            ctx.stroke();
        }
    }

    _drawHeatmap() {
        const { ctx, plotArea, viewport, matrix, maxValue, bucketSize } = this;
        const { x, y, w, h } = plotArea;

        if (maxValue === 0) return;

        // Calculate cell dimensions
        const priceRange = viewport.priceMax - viewport.priceMin;
        if (priceRange <= 0) return;

        const cellHeight = (bucketSize / priceRange) * h;
        const minCellH = Math.max(2, cellHeight);

        // Draw each bucket
        for (const [key, value] of matrix) {
            const price = parseFloat(key);
            if (price < viewport.priceMin - bucketSize || price > viewport.priceMax + bucketSize) continue;

            const py = this._priceToY(price + bucketSize / 2);
            const cellH = Math.max(minCellH, (bucketSize / priceRange) * h);

            // Normalize value (logarithmic scale for better distribution)
            const normalizedValue = maxValue > 0 ? Math.log1p(value) / Math.log1p(maxValue) : 0;
            const color = getGradientColor(HEATMAP_GRADIENT, normalizedValue);

            ctx.fillStyle = color;
            ctx.fillRect(x, py - cellH / 2, w, cellH);
        }
    }

    _drawCurrentPriceLine() {
        const { ctx, plotArea, currentPrice, viewport } = this;
        if (currentPrice <= 0) return;
        if (currentPrice < viewport.priceMin || currentPrice > viewport.priceMax) return;

        const py = this._priceToY(currentPrice);
        const { x, w } = plotArea;

        // Animated pulse
        const alpha = 0.5 + 0.3 * Math.sin(this._currentPricePhase);

        // Dashed line
        ctx.save();
        ctx.strokeStyle = COLORS.currentPriceLine;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(x, py);
        ctx.lineTo(x + w, py);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;

        // Price label
        const label = formatPrice(currentPrice, this.pricePrecision);
        ctx.font = 'bold 11px Inter, sans-serif';
        const tw = ctx.measureText(label).width;
        const lx = x + w + 4;
        const ly = py;

        ctx.fillStyle = COLORS.currentPriceLine;
        ctx.beginPath();
        // Arrow + tag shape
        ctx.roundRect(lx, ly - 10, tw + 14, 20, 3);
        ctx.fill();

        ctx.fillStyle = '#000';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, lx + 7, ly);

        ctx.restore();
    }

    _drawPriceAxis() {
        const { ctx, plotArea, viewport } = this;
        const axisX = plotArea.x + plotArea.w;

        // Axis background
        ctx.fillStyle = COLORS.bgPanelSolid;
        ctx.fillRect(axisX, 0, RENDER.priceAxisWidth, plotArea.h);

        // Border
        ctx.strokeStyle = COLORS.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(axisX, 0);
        ctx.lineTo(axisX, plotArea.h);
        ctx.stroke();

        // Price labels
        const priceTicks = generateTicks(viewport.priceMin, viewport.priceMax, 12);
        ctx.fillStyle = COLORS.textSecondary;
        ctx.font = '10px Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        for (const tick of priceTicks) {
            const py = this._priceToY(tick);
            if (py < 8 || py > plotArea.h - 8) continue;
            ctx.fillText(formatPrice(tick, this.pricePrecision), axisX + 8, py);
        }
    }

    _drawCrosshair() {
        const { ctx, plotArea, mouse } = this;
        if (mouse.x < plotArea.x || mouse.x > plotArea.x + plotArea.w) return;
        if (mouse.y < plotArea.y || mouse.y > plotArea.y + plotArea.h) return;

        // Horizontal line
        ctx.strokeStyle = COLORS.crosshair;
        ctx.lineWidth = 0.5;
        ctx.setLineDash([4, 4]);

        ctx.beginPath();
        ctx.moveTo(plotArea.x, mouse.y);
        ctx.lineTo(plotArea.x + plotArea.w, mouse.y);
        ctx.stroke();

        ctx.setLineDash([]);

        // Price at cursor
        const price = this._yToPrice(mouse.y);
        const priceBucket = Math.round(price / this.bucketSize) * this.bucketSize;
        const key = `${priceBucket}`;
        const value = this.matrix.get(key);
        const detail = this.details.get(key);

        // Tooltip
        if (value !== undefined && value > 0) {
            const tooltipLines = [
                `Price: $${formatPrice(priceBucket, this.pricePrecision)}`,
                `Liq Volume: ${formatCompact(value / 10)}`, // Undo the 10x weight
            ];
            if (detail) {
                tooltipLines.push(`Longs: ${formatCompact(detail.long / 10)}`);
                tooltipLines.push(`Shorts: ${formatCompact(detail.short / 10)}`);
            }
            this._drawTooltip(mouse.x, mouse.y, tooltipLines);
        }

        // Price tag on axis
        ctx.fillStyle = COLORS.accentPrimary;
        const axisX = plotArea.x + plotArea.w + 4;
        ctx.beginPath();
        ctx.roundRect(axisX, mouse.y - 9, RENDER.priceAxisWidth - 8, 18, 3);
        ctx.fill();

        ctx.fillStyle = '#fff';
        ctx.font = '10px Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatPrice(price, this.pricePrecision), axisX + 6, mouse.y);
    }

    _drawTooltip(x, y, lines) {
        const { ctx } = this;
        const padding = RENDER.tooltipPadding;
        ctx.font = '11px Inter, sans-serif';

        // Calculate dimensions
        let maxWidth = 0;
        for (const line of lines) {
            const w = ctx.measureText(line).width;
            if (w > maxWidth) maxWidth = w;
        }

        const boxW = maxWidth + padding * 2;
        const boxH = lines.length * 18 + padding * 2 - 4;

        // Position tooltip to avoid edge overflow
        let tx = x + 15;
        let ty = y - boxH / 2;
        if (tx + boxW > this.plotArea.x + this.plotArea.w) {
            tx = x - boxW - 15;
        }
        if (ty < 0) ty = 4;
        if (ty + boxH > this.plotArea.h) ty = this.plotArea.h - boxH - 4;

        // Background
        ctx.save();
        ctx.fillStyle = 'rgba(10, 10, 30, 0.92)';
        ctx.strokeStyle = COLORS.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(tx, ty, boxW, boxH, 6);
        ctx.fill();
        ctx.stroke();

        // Text
        ctx.fillStyle = COLORS.textPrimary;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        for (let i = 0; i < lines.length; i++) {
            const lineColor = lines[i].startsWith('Longs') ? COLORS.longColor :
                              lines[i].startsWith('Shorts') ? COLORS.shortColor :
                              COLORS.textPrimary;
            ctx.fillStyle = lineColor;
            ctx.fillText(lines[i], tx + padding, ty + padding + i * 18);
        }
        ctx.restore();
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

    _yToPrice(y) {
        const { plotArea, viewport } = this;
        return mapRange(
            plotArea.y + plotArea.h - y,
            0,
            plotArea.h,
            viewport.priceMin,
            viewport.priceMax
        );
    }

    // ─── Events ───────────────────────────────────────────────────

    _setupEvents() {
        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            this.mouse.x = e.clientX - rect.left;
            this.mouse.y = e.clientY - rect.top;
            this.mouse.hovering = true;
        });

        this.canvas.addEventListener('mouseleave', () => {
            this.mouse.hovering = false;
        });

        // Zoom with mouse wheel
        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const zoomFactor = e.deltaY > 0 ? 1.08 : 0.93;

            // Zoom around cursor price
            const cursorPrice = this._yToPrice(this.mouse.y);
            const range = this.viewport.priceMax - this.viewport.priceMin;
            const newRange = range * zoomFactor;

            // Keep cursor at same relative position
            const cursorRatio = (cursorPrice - this.viewport.priceMin) / range;
            this.viewport.priceMin = cursorPrice - newRange * cursorRatio;
            this.viewport.priceMax = cursorPrice + newRange * (1 - cursorRatio);
        }, { passive: false });
    }

    /**
     * Destroy and clean up.
     */
    destroy() {
        this.matrix = new Map();
        this.details = new Map();
    }
}
