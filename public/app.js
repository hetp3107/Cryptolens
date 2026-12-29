const chartEl = document.getElementById('chart');
const chart = LightweightCharts.createChart(chartEl, {
  layout: { background: { color: '#0d1522' }, textColor: '#8d9bb1' },
  grid: { vertLines: { color: '#1b293b' }, horzLines: { color: '#1b293b' } },
  rightPriceScale: { borderColor: '#2a3a50' },
  timeScale: { borderColor: '#2a3a50', timeVisible: true },
  crosshair: { mode: LightweightCharts.CrosshairMode.Normal }
});
const candles = chart.addCandlestickSeries({
  upColor: '#55c8b5', downColor: '#ef7185',
  borderUpColor: '#55c8b5', borderDownColor: '#ef7185',
  wickUpColor: '#55c8b5', wickDownColor: '#ef7185'
});
const volume = chart.addHistogramSeries({
  priceFormat: { type: 'volume' }, priceScaleId: '',
  scaleMargins: { top: 0.82, bottom: 0 }
});


const fullscreenButton = document.getElementById('fullscreenChart');
const chartCard = document.querySelector('.chartcard');

function syncFullscreenControl() {
  const isFullscreen = document.fullscreenElement === chartCard;
  fullscreenButton.textContent = isFullscreen ? '✕ Exit full screen' : '⛶ Full screen';
  fullscreenButton.setAttribute('aria-label', isFullscreen ? 'Exit chart full screen' : 'Open chart in full screen');
  requestAnimationFrame(() => chart.applyOptions({
    width: chartEl.clientWidth,
    height: chartEl.clientHeight
  }));
}

fullscreenButton.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement === chartCard) {
      await document.exitFullscreen();
    } else if (chartCard.requestFullscreen) {
      await chartCard.requestFullscreen();
    } else {
      feedEl.textContent = 'Full-screen mode is not supported by this browser.';
    }
  } catch (error) {
    feedEl.textContent = 'Could not open full-screen mode. Check browser permissions.';
    console.warn('Chart fullscreen request was not completed', error);
  }
});
document.addEventListener('fullscreenchange', syncFullscreenControl);

let symbol = 'BTCUSDT';
let interval = '15m';
let socket = null;
let generation = 0;
let reconnectTimer = null;
let reconnectAttempt = 0;
let lastMessageAt = 0;
let latestCandleTime = 0;
let staleTimer = null;

const fmt = n => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const priceEl = document.getElementById('price');
const changeEl = document.getElementById('change');
const feedEl = document.getElementById('feedStatus');
const connectionEl = document.getElementById('connection');
const statusDot = document.querySelector('.status i');

function status(message, state = 'waiting') {
  connectionEl.textContent = message;
  const colors = { connected: '#55c8b5', waiting: '#e6b65e', error: '#ef7185' };
  statusDot.style.background = colors[state] || colors.waiting;
  statusDot.style.boxShadow = '0 0 12px ' + (colors[state] || colors.waiting);
}

let historicalCandles = [];

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : NaN;
}
function sma(values, period) {
  return values.length >= period ? average(values.slice(-period)) : NaN;
}
function calculateRsi(closes, period = 14) {
  if (closes.length <= period) return NaN;
  let gains = 0, losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const delta = closes[i] - closes[i - 1];
    if (delta > 0) gains += delta;
    else losses -= delta;
  }
  if (losses === 0) return gains === 0 ? 50 : 100;
  const rs = (gains / period) / (losses / period);
  return 100 - (100 / (1 + rs));
}
function calculateAtr(data, period = 14) {
  if (data.length <= period) return NaN;
  const ranges = [];
  for (let i = 1; i < data.length; i++) {
    const current = data[i], previous = data[i - 1];
    ranges.push(Math.max(current.high - current.low,
      Math.abs(current.high - previous.close),
      Math.abs(current.low - previous.close)));
  }
  return average(ranges.slice(-period));
}
function renderLearningAnalysis(data) {
  if (!Array.isArray(data) || data.length < 20) return;
  const closes = data.map(item => item.close);
  const latest = data[data.length - 1];
  const fast = sma(closes, 20);
  const slow = sma(closes, 50);
  const rsi = calculateRsi(closes);
  const atr = calculateAtr(data);
  const avgVolume = average(data.slice(-20).map(item => item.volume || 0));
  const recentVolume = latest.volume || 0;
  const volumeRatio = avgVolume > 0 ? recentVolume / avgVolume : NaN;

  const trendValue = document.getElementById('trendValue');
  const trendDetail = document.getElementById('trendDetail');
  if (Number.isFinite(slow)) {
    trendValue.textContent = fast > slow ? '20-period average above 50-period' :
      fast < slow ? '20-period average below 50-period' : 'Averages are close';
    trendDetail.textContent = '20-period: ' + fmt(fast) + ' · 50-period: ' + fmt(slow) +
      '. This describes recent average-price alignment, not a forecast.';
  } else {
    trendValue.textContent = 'Short history available';
    trendDetail.textContent = 'More candles are needed to compare the 20- and 50-period averages.';
  }

  document.getElementById('rsiValue').textContent = Number.isFinite(rsi) ? rsi.toFixed(1) : '—';
  document.getElementById('rsiDetail').textContent = !Number.isFinite(rsi) ? 'Not enough candles yet.' :
    rsi >= 70 ? 'Recent upward momentum is relatively strong by this indicator; it is not a timing signal.' :
    rsi <= 30 ? 'Recent downward momentum is relatively strong by this indicator; it is not a timing signal.' :
    'Within the commonly observed middle range; RSI can remain here while prices move.';

  document.getElementById('atrValue').textContent = Number.isFinite(atr) ?
    fmt(atr) + ' USDT' : '—';
  document.getElementById('atrDetail').textContent = Number.isFinite(atr) && latest.close > 0 ?
    'Average true range is about ' + (atr / latest.close * 100).toFixed(2) +
    '% of the latest close over the recent 14-candle calculation.' : 'Not enough candles yet.';

  document.getElementById('volumeValue').textContent = Number.isFinite(volumeRatio) ?
    volumeRatio.toFixed(2) + '× recent average' : '—';
  document.getElementById('volumeDetail').textContent = Number.isFinite(volumeRatio) ?
    'Latest candle volume compared with the mean of the last 20 candles. Volume alone does not explain direction.' :
    'Waiting for usable volume history.';
  document.getElementById('analysisUpdated').textContent =
    'Updated ' + new Date().toLocaleTimeString() + ' · ' + data.length + ' candles considered';
}

function setPrice(value) {
  priceEl.textContent = fmt(value);
}
function closeSocket() {
  if (socket) {
    const old = socket;
    socket = null;
    old.onclose = null;
    old.onerror = null;
    old.onmessage = null;
    old.close();
  }
}
function scheduleReconnect(myGeneration) {
  if (myGeneration !== generation || document.hidden || reconnectTimer) return;
  const delay = Math.min(30000, 2000 * Math.pow(2, reconnectAttempt));
  reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
  status('Feed interrupted · retrying in ' + Math.round(delay / 1000) + 's', 'waiting');
  feedEl.textContent = 'Live updates interrupted. Retrying automatically…';
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (myGeneration === generation && !document.hidden) connectStream(myGeneration);
  }, delay);
}
function connectStream(myGeneration) {
  if (myGeneration !== generation || document.hidden) return;
  closeSocket();
  const stream = symbol.toLowerCase() + '@kline_' + interval;
  const ws = new WebSocket('wss://stream.binance.com:9443/ws/' + stream);
  socket = ws;
  ws.onopen = () => {
    if (myGeneration !== generation) return ws.close();
    reconnectAttempt = 0;
    lastMessageAt = Date.now();
    status('Connected to public market feed', 'connected');
    feedEl.textContent = 'Live stream connected · waiting for next update';
  };
  ws.onmessage = event => {
    if (myGeneration !== generation || ws !== socket) return;
    try {
      const payload = JSON.parse(event.data);
      const k = payload && payload.k;
      if (!k) return;
      const item = {
        time: Math.floor(k.t / 1000),
        open: Number(k.o), high: Number(k.h),
        low: Number(k.l), close: Number(k.c)
      };
      if (![item.time, item.open, item.high, item.low, item.close].every(Number.isFinite)) return;
      if (item.time < latestCandleTime) return;
      lastMessageAt = Date.now();
      latestCandleTime = Math.max(latestCandleTime, item.time);
      candles.update(item);
      const existingIndex = historicalCandles.findIndex(row => row.time === item.time);
      if (existingIndex >= 0) historicalCandles[existingIndex] = item;
      else historicalCandles.push(item);
      renderLearningAnalysis(historicalCandles);
      volume.update({
        time: item.time, value: Number(k.v),
        color: item.close >= item.open ? '#286b67' : '#793b4a'
      });
      setPrice(item.close);
      changeEl.textContent = 'Live candle · ' + (k.x ? 'closed' : 'updating');
      status('Connected to public market feed', 'connected');
      feedEl.textContent = 'Live data received · updated ' + new Date(lastMessageAt).toLocaleTimeString();
    } catch (error) {
      console.warn('Ignored an invalid market stream message', error);
    }
  };
  ws.onerror = () => {
    if (myGeneration === generation) ws.close();
  };
  ws.onclose = () => {
    if (myGeneration !== generation || ws !== socket) return;
    socket = null;
    scheduleReconnect(myGeneration);
  };
}
async function load() {
  const myGeneration = ++generation;
  closeSocket();
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = null;
  reconnectAttempt = 0;
  lastMessageAt = 0;
  latestCandleTime = 0;
  status('Loading public market data…', 'waiting');
  feedEl.textContent = 'Loading historical candles…';
  changeEl.textContent = 'Waiting for live updates';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const endpoints = [
      'https://data-api.binance.vision/api/v3/klines',
      'https://api.binance.com/api/v3/klines',
      'https://api1.binance.com/api/v3/klines',
      'https://api2.binance.com/api/v3/klines'
    ];
    const monthMs = 30 * 24 * 60 * 60 * 1000;
    const intervalMs = { '15m': 15 * 60 * 1000, '1h': 60 * 60 * 1000, '4h': 4 * 60 * 60 * 1000 }[interval];
    const targetStart = Date.now() - monthMs;
    let rows = null;
    let lastFetchError = null;
    for (const endpoint of endpoints) {
      try {
        const collected = [];
        let cursor = targetStart;
        for (let page = 0; page < 5; page++) {
          const query = '?symbol=' + encodeURIComponent(symbol) +
            '&interval=' + encodeURIComponent(interval) +
            '&startTime=' + Math.floor(cursor) + '&limit=1000';
          const response = await fetch(endpoint + query, {
            signal: controller.signal, cache: 'no-store'
          });
          if (!response.ok) throw new Error('Market data request failed (' + response.status + ')');
          const data = await response.json();
          if (!Array.isArray(data) || data.length === 0) {
            if (collected.length) break;
            throw new Error('No historical candles returned for ' + symbol);
          }
          collected.push(...data);
          if (data.length < 1000) break;
          const nextCursor = Number(data[data.length - 1][0]) + intervalMs;
          if (!Number.isFinite(nextCursor) || nextCursor <= cursor) break;
          cursor = nextCursor;
          if (cursor >= Date.now()) break;
        }
        if (!collected.length) throw new Error('No historical candles returned for ' + symbol);
        rows = collected;
        break;
      } catch (error) {
        lastFetchError = error;
        if (controller.signal.aborted) throw error;
      }
    }
    if (!rows) throw lastFetchError || new Error('All historical market-data endpoints failed');
    if (myGeneration !== generation) return;
    if (!Array.isArray(rows) || rows.length === 0) throw new Error('No candle data was returned');
    const validRows = rows.filter(row => Array.isArray(row) && row.length >= 6);
    const candleData = validRows.map(row => ({
      time: Math.floor(Number(row[0]) / 1000),
      open: Number(row[1]), high: Number(row[2]),
      low: Number(row[3]), close: Number(row[4])
    })).filter(x => Object.values(x).every(Number.isFinite));
    const volumeData = validRows.map(row => ({
      time: Math.floor(Number(row[0]) / 1000),
      value: Number(row[5]),
      color: Number(row[4]) >= Number(row[1]) ? '#286b67' : '#793b4a'
    })).filter(x => Number.isFinite(x.time) && Number.isFinite(x.value));
    if (!candleData.length || candleData.length !== volumeData.length) {
      throw new Error('Market data contained invalid candles');
    }
    historicalCandles = candleData.slice();
    candles.setData(candleData);
    volume.setData(volumeData);
    renderLearningAnalysis(historicalCandles);
    latestCandleTime = candleData[candleData.length - 1].time;
    setPrice(candleData[candleData.length - 1].close);
    // Keep the full requested 30-day window visible on first load, including on narrow mobile screens.
    chart.timeScale().setVisibleRange({
      from: Math.floor(targetStart / 1000),
      to: Math.floor(Date.now() / 1000)
    });
    feedEl.textContent = 'Loaded ' + candleData.length.toLocaleString() + ' historical candles · connecting live stream…';
    connectStream(myGeneration);
  } catch (error) {
    if (myGeneration !== generation) return;
    status('Market feed unavailable', 'error');
    feedEl.textContent = error.name === 'AbortError'
      ? 'Historical data request timed out. Check your connection and retry.'
      : 'Could not load ' + symbol + ' historical candles. ' + (error.message || 'The public data provider may be unavailable.');
    priceEl.textContent = '—';
    changeEl.textContent = 'No current price';
    console.error('CryptoLens market data error:', error);
  } finally {
    clearTimeout(timeout);
  }
}

document.getElementById('symbol').addEventListener('change', event => {
  symbol = event.target.value;
  document.getElementById('chartTitle').textContent =
    symbol === 'BTCUSDT' ? 'BTC / USDT' : 'ETH / USDT';
  load();
});
document.querySelectorAll('[data-interval]').forEach(button => {
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-interval]').forEach(item => item.classList.remove('active'));
    button.classList.add('active');
    interval = button.dataset.interval;
    load();
  });
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = null;
    closeSocket();
    status('Feed paused while tab is hidden', 'waiting');
  } else {
    load();
  }
});
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => chart.applyOptions({ width: chartEl.clientWidth })).observe(chartEl);
}
staleTimer = setInterval(() => {
  if (document.hidden || !socket || socket.readyState !== WebSocket.OPEN || !lastMessageAt) return;
  if (Date.now() - lastMessageAt > 30000) {
    status('No recent market updates · reconnecting', 'error');
    feedEl.textContent = 'Live feed appears stale. Reconnecting…';
    socket.close();
  }
}, 5000);
load();
