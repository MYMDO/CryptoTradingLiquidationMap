/**
 * CryptoLiqMap — Utility Functions
 * Formatters, math helpers, color interpolation, and general utilities.
 */

/**
 * Format a number with K/M/B suffixes.
 * @param {number} num
 * @param {number} [decimals=1]
 * @returns {string}
 */
export function formatCompact(num, decimals = 1) {
    if (num === null || num === undefined || isNaN(num)) return '—';
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(decimals)}B`;
    if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(decimals)}M`;
    if (abs >= 1e3) return `${sign}${(abs / 1e3).toFixed(decimals)}K`;
    return `${sign}${abs.toFixed(decimals)}`;
}

/**
 * Format a price with appropriate decimal places.
 * @param {number} price
 * @param {number} [precision=2]
 * @returns {string}
 */
export function formatPrice(price, precision = 2) {
    if (price === null || price === undefined || isNaN(price)) return '—';
    return price.toLocaleString('en-US', {
        minimumFractionDigits: precision,
        maximumFractionDigits: precision,
    });
}

/**
 * Format USD value.
 * @param {number} value
 * @param {number} [decimals=0]
 * @returns {string}
 */
export function formatUSD(value, decimals = 0) {
    if (value === null || value === undefined || isNaN(value)) return '$—';
    return '$' + formatCompact(value, decimals);
}

/**
 * Format percentage.
 * @param {number} value
 * @param {number} [decimals=2]
 * @returns {string}
 */
export function formatPercent(value, decimals = 2) {
    if (value === null || value === undefined || isNaN(value)) return '—%';
    const sign = value >= 0 ? '+' : '';
    return `${sign}${value.toFixed(decimals)}%`;
}

/**
 * Format timestamp to locale string.
 * @param {number} ts — ms timestamp
 * @param {boolean} [withDate=false]
 * @returns {string}
 */
export function formatTime(ts, withDate = false) {
    const d = new Date(ts);
    const time = d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
    if (!withDate) return time;
    const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `${date} ${time}`;
}

/**
 * Format time axis label based on timeframe.
 * @param {number} ts
 * @param {string} tfId — timeframe id like '1h', '4h', '1d'
 * @returns {string}
 */
export function formatTimeAxis(ts, tfId) {
    const d = new Date(ts);
    if (tfId === '1d') {
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    }
    if (tfId === '4h' || tfId === '1h') {
        return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/**
 * Relative time (e.g., "3s ago", "2m ago").
 * @param {number} ts
 * @returns {string}
 */
export function timeAgo(ts) {
    const diff = Date.now() - ts;
    if (diff < 1000) return 'now';
    if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return `${Math.floor(diff / 86400000)}d ago`;
}

/**
 * Interpolate between two colors.
 * @param {number[]} c1 — [r, g, b, a]
 * @param {number[]} c2 — [r, g, b, a]
 * @param {number} t — 0..1
 * @returns {number[]}
 */
export function lerpColor(c1, c2, t) {
    return [
        Math.round(c1[0] + (c2[0] - c1[0]) * t),
        Math.round(c1[1] + (c2[1] - c1[1]) * t),
        Math.round(c1[2] + (c2[2] - c1[2]) * t),
        c1[3] + (c2[3] - c1[3]) * t,
    ];
}

/**
 * Get color from a gradient array based on normalized value (0..1).
 * @param {Array<{stop: number, color: number[]}>} gradient
 * @param {number} value — 0..1
 * @returns {string} — rgba() CSS string
 */
export function getGradientColor(gradient, value) {
    const v = Math.max(0, Math.min(1, value));
    // Find the two surrounding stops
    let lower = gradient[0];
    let upper = gradient[gradient.length - 1];
    for (let i = 0; i < gradient.length - 1; i++) {
        if (v >= gradient[i].stop && v <= gradient[i + 1].stop) {
            lower = gradient[i];
            upper = gradient[i + 1];
            break;
        }
    }
    const range = upper.stop - lower.stop;
    const t = range === 0 ? 0 : (v - lower.stop) / range;
    const c = lerpColor(lower.color, upper.color, t);
    return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${c[3]})`;
}

/**
 * Simple EMA calculation.
 * @param {number[]} data
 * @param {number} period
 * @returns {number[]}
 */
export function calculateEMA(data, period) {
    const result = [];
    const multiplier = 2 / (period + 1);
    let ema = data[0];
    result.push(ema);
    for (let i = 1; i < data.length; i++) {
        ema = (data[i] - ema) * multiplier + ema;
        result.push(ema);
    }
    return result;
}

/**
 * Debounce a function.
 * @param {Function} fn
 * @param {number} delay
 * @returns {Function}
 */
export function debounce(fn, delay) {
    let timer = null;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
}

/**
 * Throttle a function.
 * @param {Function} fn
 * @param {number} limit
 * @returns {Function}
 */
export function throttle(fn, limit) {
    let lastCall = 0;
    let timer = null;
    return (...args) => {
        const now = Date.now();
        const remaining = limit - (now - lastCall);
        clearTimeout(timer);
        if (remaining <= 0) {
            lastCall = now;
            fn(...args);
        } else {
            timer = setTimeout(() => {
                lastCall = Date.now();
                fn(...args);
            }, remaining);
        }
    };
}

/**
 * Clamp value between min and max.
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

/**
 * Linear interpolation.
 * @param {number} a
 * @param {number} b
 * @param {number} t — 0..1
 * @returns {number}
 */
export function lerp(a, b, t) {
    return a + (b - a) * t;
}

/**
 * Map a value from one range to another.
 * @param {number} value
 * @param {number} inMin
 * @param {number} inMax
 * @param {number} outMin
 * @param {number} outMax
 * @returns {number}
 */
export function mapRange(value, inMin, inMax, outMin, outMax) {
    if (inMax === inMin) return outMin;
    return outMin + ((value - inMin) / (inMax - inMin)) * (outMax - outMin);
}

/**
 * Generate a unique ID.
 * @returns {string}
 */
export function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/**
 * Deep clone an object.
 * @param {*} obj
 * @returns {*}
 */
export function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
}

/**
 * Simple event emitter mixin.
 */
export class EventEmitter {
    constructor() {
        this._listeners = {};
    }

    on(event, fn) {
        if (!this._listeners[event]) this._listeners[event] = [];
        this._listeners[event].push(fn);
        return this;
    }

    off(event, fn) {
        if (!this._listeners[event]) return this;
        this._listeners[event] = this._listeners[event].filter(f => f !== fn);
        return this;
    }

    emit(event, ...args) {
        if (!this._listeners[event]) return;
        for (const fn of this._listeners[event]) {
            try {
                fn(...args);
            } catch (e) {
                console.error(`EventEmitter error in "${event}":`, e);
            }
        }
    }

    removeAllListeners(event) {
        if (event) {
            delete this._listeners[event];
        } else {
            this._listeners = {};
        }
    }
}

/**
 * Nice number for axis scale (based on chart.js algorithm).
 * @param {number} range
 * @param {boolean} round
 * @returns {number}
 */
export function niceNum(range, round = false) {
    const exponent = Math.floor(Math.log10(range));
    const fraction = range / Math.pow(10, exponent);
    let niceFraction;
    if (round) {
        if (fraction < 1.5) niceFraction = 1;
        else if (fraction < 3) niceFraction = 2;
        else if (fraction < 7) niceFraction = 5;
        else niceFraction = 10;
    } else {
        if (fraction <= 1) niceFraction = 1;
        else if (fraction <= 2) niceFraction = 2;
        else if (fraction <= 5) niceFraction = 5;
        else niceFraction = 10;
    }
    return niceFraction * Math.pow(10, exponent);
}

/**
 * Generate nice tick values for an axis.
 * @param {number} min
 * @param {number} max
 * @param {number} maxTicks
 * @returns {number[]}
 */
export function generateTicks(min, max, maxTicks = 10) {
    const range = niceNum(max - min);
    const tickSpacing = niceNum(range / (maxTicks - 1), true);
    const niceMin = Math.floor(min / tickSpacing) * tickSpacing;
    const niceMax = Math.ceil(max / tickSpacing) * tickSpacing;
    const ticks = [];
    for (let v = niceMin; v <= niceMax + tickSpacing * 0.5; v += tickSpacing) {
        ticks.push(parseFloat(v.toFixed(10)));
    }
    return ticks;
}
