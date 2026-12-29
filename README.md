# CryptoLens AI

A read-only educational cryptocurrency chart viewer for BTC/USDT and ETH/USDT. It displays public exchange candles and a live WebSocket candle stream. It does not provide trading signals, execute trades, connect to accounts, or make price predictions.

## Run

```bash
npm start
```

Open http://localhost:3000. Railway can build this repository using the included Dockerfile.

## Data and limitations

Market data is requested from Binance public market-data endpoints. Availability, rate limits, regional access, and network conditions can affect the feed. This is an educational chart viewer, not investment advice or a production trading system. No user accounts or financial transactions are supported.
