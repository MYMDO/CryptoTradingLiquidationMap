# 🔥 CryptoLiqMap — Real-Time Crypto Liquidation Heatmap

![License: MIT](https://img.shields.io/badge/License-MIT-violet.svg)
![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-yellow.svg)
![No Build](https://img.shields.io/badge/Build-None_Required-green.svg)
![Exchanges](https://img.shields.io/badge/Exchanges-Binance%20%7C%20Bybit%20%7C%20OKX-blue.svg)

**Professional-grade cryptocurrency futures liquidation heatmap** with real-time WebSocket data from multiple exchanges. Visualize liquidation clusters, identify key price levels, and anticipate market movements — entirely in the browser.

> 🌐 **[Live Demo on GitHub Pages →](https://your-username.github.io/CryptoTradingLiquidationMap/)**

---

## ✨ Features

- 🔴 **Real-Time Liquidation Heatmap** — Canvas-based visualization showing liquidation intensity across price levels
- 📊 **Candlestick Chart Overlay** — OHLCV candlesticks with EMA(20/50) lines overlaid on the heatmap
- 🌐 **Multi-Exchange Data** — Streams from **Binance**, **Bybit**, and **OKX** simultaneously
- ⚡ **Live Liquidation Feed** — Real-time scrolling feed of liquidation events as they happen
- 🎯 **Estimated Liquidation Levels** — Models liquidation clusters based on leverage (10x–125x) and historical volume
- 📈 **Market Statistics** — Live price, 24h change, open interest, volume, and liquidation totals
- 🔍 **Interactive Crosshair** — Hover to see exact price, liquidation volume, and long/short breakdown
- 🖱️ **Zoom & Pan** — Mouse wheel to zoom, crosshair for precision
- 🪙 **20 Trading Pairs** — BTC, ETH, SOL, BNB, XRP, DOGE, ADA, AVAX, DOT, LINK, and more
- ⏱️ **Multiple Timeframes** — 1m, 5m, 15m, 1H, 4H, 1D
- 🎨 **Professional Dark Theme** — Glassmorphism panels, gradient accents, micro-animations
- 📱 **Responsive Design** — Adapts to different screen sizes
- 🚀 **Zero Dependencies** — Pure vanilla HTML/CSS/JS, no build step required
- 🆓 **100% Free APIs** — No API keys needed, all public market data

---

## 📸 How It Looks

The heatmap uses a color intensity scale from dark (low liquidation volume) to bright (high liquidation volume):

```
  transparent → indigo → blue → cyan → green → yellow → orange → red → white-hot
     (none)      (low)                   (medium)                  (high)  (extreme)
```

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    WebSocket Streams                         │
│  Binance (!forceOrder@arr)  ·  Bybit (allLiquidation)       │
│  OKX (liquidation-orders)                                   │
└────────────────┬────────────────────────────────────────────┘
                 │
         ┌───────▼────────┐
         │  WS Manager    │ Auto-reconnect, unified events
         └───────┬────────┘
                 │
         ┌───────▼────────┐
         │ Data Processor  │ Normalize, bucket, estimate levels
         └──┬──────────┬──┘
            │          │
     ┌──────▼──┐  ┌───▼──────────┐
     │ Heatmap │  │   Chart      │  Canvas-based rendering
     │ Renderer│  │   Renderer   │  (30 FPS render loop)
     └─────────┘  └──────────────┘
```

### Data Sources (Free, No API Key Required)

| Source | Endpoint | Data |
|--------|----------|------|
| Binance WebSocket | `wss://fstream.binance.com/market/ws/!forceOrder@arr` | Real-time liquidations |
| Bybit WebSocket | `wss://stream.bybit.com/v5/public/linear` | Real-time liquidations |
| OKX WebSocket | `wss://ws.okx.com:8443/ws/v5/public` | Real-time liquidations |
| Binance REST | `/fapi/v1/klines` | Candlestick (OHLCV) data |
| Binance REST | `/fapi/v1/ticker/24hr` | 24h market statistics |
| Binance REST | `/fapi/v1/openInterest` | Current open interest |

---

## 🔬 How the Liquidation Map Works

### Liquidation Price Formula

When a trader opens a **leveraged position**, their liquidation price is:

- **Long position**: `Liquidation Price = Entry Price × (1 - 1/Leverage)`
- **Short position**: `Liquidation Price = Entry Price × (1 + 1/Leverage)`

For example, a **50x long** opened at $78,000 would be liquidated at:
`$78,000 × (1 - 1/50) = $78,000 × 0.98 = $76,440`

### Heatmap Generation

1. **Historical Analysis**: For each candle in the chart, the system calculates where positions opened at that price would be liquidated at various leverage levels (10x, 25x, 50x, 75x, 100x, 125x).

2. **Volume Weighting**: Liquidation levels are weighted by:
   - **Trading volume** at the entry price (higher volume = more positions)
   - **Leverage factor** (higher leverage = more concentrated liquidation risk)
   - **Distance decay** (levels closer to current price are more relevant)

3. **Real-Time Events**: Actual liquidation events from WebSocket streams are overlaid with 10× weight, making real liquidation clusters visually prominent.

4. **Color Mapping**: Logarithmic normalization maps the cumulative liquidation volume per price bucket to a color gradient.

---

## 🚀 Quick Start

### Option 1: Direct Open
Simply open `index.html` in a modern browser. That's it!

### Option 2: Local Server
```bash
# Using Python
python3 -m http.server 8090

# Using Node.js
npx serve .

# Using PHP
php -S localhost:8090
```

Then visit `http://localhost:8090`

### Option 3: GitHub Pages
1. Fork this repository
2. Go to **Settings → Pages**
3. Set source to **Deploy from a branch** → `main` / `root`
4. Your map is live at `https://your-username.github.io/CryptoTradingLiquidationMap/`

---

## 📁 Project Structure

```
CryptoTradingLiquidationMap/
├── index.html                  # Main entry point
├── css/
│   └── style.css               # Complete design system
├── js/
│   ├── app.js                  # Application orchestrator
│   ├── config.js               # Constants & endpoints
│   ├── websocket-manager.js    # Multi-exchange WS connections
│   ├── data-processor.js       # Data normalization & aggregation
│   ├── heatmap-renderer.js     # Canvas-based heatmap engine
│   ├── chart-renderer.js       # Candlestick chart overlay
│   ├── ui-controller.js        # UI interactions & controls
│   └── utils.js                # Formatters & math helpers
├── assets/
│   └── favicon.svg             # App icon
└── README.md
```

---

## ⚙️ Configuration

All configuration is in `js/config.js`:

- **Symbols**: Add/remove trading pairs
- **Timeframes**: Customize available intervals
- **Leverage levels**: Modify estimated leverage settings
- **Color gradient**: Adjust heatmap color scheme
- **Rendering**: FPS, bucket counts, axis dimensions

---

## 🔑 Key Technologies

- **HTML5 Canvas** — High-performance 2D rendering
- **WebSocket API** — Real-time data streaming
- **ES Modules** — Clean modular architecture
- **CSS Custom Properties** — Themeable design system
- **Fetch API** — REST data retrieval
- **requestAnimationFrame** — Smooth 30 FPS rendering

---

## ⚠️ Important Notes

- **Browser Only**: This application runs entirely in the browser. No server required.
- **No API Keys**: All data comes from public market data endpoints.
- **Rate Limits**: Binance REST endpoints have rate limits. The app respects these with reasonable polling intervals (5s).
- **Data Accuracy**: The heatmap shows *estimated* liquidation levels based on public data. Actual liquidation volumes may differ since individual trader positions are private.
- **WebSocket Limits**: Exchanges may throttle WebSocket data (e.g., Binance sends only the largest liquidation per symbol per 1000ms).

---

## 📄 License

MIT License — See [LICENSE](LICENSE) for details.

---

## 🙏 Attribution

- Market data provided by [Binance](https://www.binance.com/), [Bybit](https://www.bybit.com/), and [OKX](https://www.okx.com/)
- Inspired by [CoinGlass](https://www.coinglass.com/) liquidation heatmap
- Typography: [Inter](https://fonts.google.com/specimen/Inter) & [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono)
