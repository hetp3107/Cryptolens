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


/* Lightweight chart drawing layer: annotations only, no order or trade functionality. */
(function initDrawingTools(){
  const ns='http://www.w3.org/2000/svg';
  const layer=document.createElementNS(ns,'svg');
  layer.setAttribute('id','drawingLayer');
  layer.setAttribute('aria-label','Chart drawings');
  chartEl.appendChild(layer);
  const toolbar=document.getElementById('drawingToolbar');
  const hint=document.getElementById('drawingHint');
  const colorInput=document.getElementById('drawingColor');
  const buttons=[...toolbar.querySelectorAll('[data-tool]')];
  let tool='cursor', items=[], selected=null, draft=null, dragging=null;
  let undoStack=[], redoStack=[];
  const key=()=> 'cryptolens-drawings-v1-'+symbol+'-'+interval;
  const clone=x=>JSON.parse(JSON.stringify(x));
  const snapshot=()=>{undoStack.push(clone(items));if(undoStack.length>80)undoStack.shift();redoStack=[];};
  const save=()=>{try{localStorage.setItem(key(),JSON.stringify(items));}catch(e){hint.textContent='Browser storage is unavailable; drawings remain until this page is closed.';}};
  const loadSaved=()=>{try{const v=JSON.parse(localStorage.getItem(key())||'[]');items=Array.isArray(v)?v:[];}catch(e){items=[];}selected=null;undoStack=[];redoStack=[];render();};
  const pointAt=(x,y)=>{const time=chart.timeScale().coordinateToTime(x);const price=candles.coordinateToPrice(y);if(time==null||!Number.isFinite(Number(price)))return null;return {time:Number(time),price:Number(price)};};
  const xy=p=>{const x=chart.timeScale().timeToCoordinate(p.time);const y=candles.priceToCoordinate(p.price);return Number.isFinite(x)&&Number.isFinite(y)?{x,y}:null;};
  const add=(tag,attrs,parent=layer)=>{const el=document.createElementNS(ns,tag);Object.entries(attrs||{}).forEach(([k,v])=>el.setAttribute(k,String(v)));parent.appendChild(el);return el;};
  const bounds=d=>{const a=xy(d.a),b=xy(d.b);return a&&b?{a,b}:null;};
  function renderOne(d){
    const b=bounds(d);if(!b)return;
    const x1=b.a.x,y1=b.a.y,x2=b.b.x,y2=b.b.y;
    const stroke=d.color||'#63d6ce', isSelected=d.id===selected;
    const common={class:'drawing-shape'+(isSelected?' selected':''),stroke,'data-id':d.id};
    if(d.type==='trend'||d.type==='arrow'){
      if(d.type==='arrow')common['marker-end']='url(#drawArrow)';
      add('line',{...common,x1,y1,x2,y2});
    }else if(d.type==='horizontal'){
      add('line',{...common,x1:0,y1,x2:layer.clientWidth,y2:y1});
    }else if(d.type==='vertical'){
      add('line',{...common,x1,y1:0,x2:x1,y2:layer.clientHeight});
    }else if(d.type==='rectangle'){
      add('rect',{...common,class:'drawing-shape drawing-rectangle'+(isSelected?' selected':''),style:'fill:'+stroke+';fill-opacity:0.22',x:Math.min(x1,x2),y:Math.min(y1,y2),width:Math.max(1,Math.abs(x2-x1)),height:Math.max(1,Math.abs(y2-y1))});
    }else if(d.type==='brush'){
      const pts=(d.points||[]).map(xy).filter(Boolean).map(p=>p.x+','+p.y).join(' ');
      if(pts)add('polyline',{...common,points:pts,'stroke-linecap':'round','stroke-linejoin':'round'});
    }else if(d.type==='text'){
      const t=add('text',{x:x1,y:y1,fill:stroke,'data-id':d.id,class:isSelected?'selected':''});
      t.textContent=d.text||'Note';
    }else if(d.type==='long'||d.type==='short'){
      const entry=d.a.price,dist=Math.abs(d.b.price-entry),target=d.type==='long'?entry+dist:entry-dist,risk=d.type==='long'?entry-dist:entry+dist;
      const ty=candles.priceToCoordinate(target),ey=candles.priceToCoordinate(entry),ry=candles.priceToCoordinate(risk);
      if(![ty,ey,ry].every(Number.isFinite))return;
      const left=Math.min(x1,x2),width=Math.max(12,Math.abs(x2-x1));
      const profitTop=Math.min(ty,ey),profitH=Math.max(2,Math.abs(ey-ty));
      const riskTop=Math.min(ey,ry),riskH=Math.max(2,Math.abs(ry-ey));
      const profitColor=d.type==='long'?'#36c99a':'#36c99a',riskColor='#ef7185';
      add('rect',{class:'drawing-zone','data-id':d.id,x:left,y:profitTop,width,height:profitH,fill:profitColor,stroke:profitColor});
      add('rect',{class:'drawing-zone','data-id':d.id,x:left,y:riskTop,width,height:riskH,fill:riskColor,stroke:riskColor});
      const label=add('text',{x:left+5,y:profitTop+15,fill:'#edf3ff','data-id':d.id});
      label.textContent=(d.type==='long'?'LONG':'SHORT')+' · illustrative scenario';
      const e=add('text',{x:left+5,y:ey-5,fill:'#edf3ff','data-id':d.id});e.textContent='Hypothetical entry';
      const t=add('text',{x:left+5,y:ty+(ty<ey?-5:15),fill:'#edf3ff','data-id':d.id});t.textContent='Scenario boundary';
    }
  }
  function render(){
    const w=chartEl.clientWidth,h=chartEl.clientHeight;
    layer.setAttribute('viewBox','0 0 '+w+' '+h);layer.setAttribute('width',w);layer.setAttribute('height',h);
    layer.innerHTML='';
    const defs=add('defs',{});const marker=add('marker',{id:'drawArrow',markerWidth:8,markerHeight:8,refX:6,refY:3,orient:'auto'},defs);
    add('path',{d:'M0,0 L0,6 L7,3 z',fill:'#63d6ce'},marker);
    items.forEach(renderOne);if(draft)renderOne(draft);
    layer.classList.toggle('active',tool!=='cursor');
  }
  function setTool(next){
    tool=next;buttons.forEach(b=>b.classList.toggle('active',b.dataset.tool===tool));
    const labels={cursor:'Select a drawing to highlight it. Drag a selected drawing to move it.',trend:'Drag between two points to draw a trend line.',rectangle:'Drag to draw a rectangle.',horizontal:'Tap or click the chart to place a horizontal line.',vertical:'Tap or click the chart to place a vertical line.',arrow:'Drag to draw an arrow.',brush:'Draw freely on the chart.',text:'Tap or click the chart, then enter a note.',long:'Drag from hypothetical entry to an illustrative upside boundary.',short:'Drag from hypothetical entry to an illustrative downside boundary.'};
    hint.textContent=labels[tool]||'Draw on chart.';
    render();
  }
  function id(){return 'd'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
  function addItem(d){snapshot();items.push(d);selected=d.id;save();render();}
  function localXY(e){const r=layer.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
  function anchorMove(p,dx,dy){const q=xy(p);if(!q)return p;return pointAt(q.x+dx,q.y+dy)||p;}
  function moveDrawing(d,dx,dy){
    if(d.a)d.a=anchorMove(d.a,dx,dy);
    if(d.b)d.b=anchorMove(d.b,dx,dy);
    if(d.points)d.points=d.points.map(p=>anchorMove(p,dx,dy));
  }
  buttons.forEach(b=>b.addEventListener('click',()=>setTool(b.dataset.tool)));
  colorInput.addEventListener('change',()=>{if(selected){snapshot();const d=items.find(x=>x.id===selected);if(d)d.color=colorInput.value;save();render();}});
  layer.addEventListener('pointerdown',e=>{
    const pxy=localXY(e),p=pointAt(pxy.x,pxy.y);if(!p)return;
    const target=e.target.closest('[data-id]');
    if(tool==='cursor'){
      if(target){
        const d=items.find(x=>x.id===target.getAttribute('data-id'));if(!d)return;
        selected=d.id;colorInput.value=d.color||'#63d6ce';snapshot();
        dragging={id:d.id,last:pxy};layer.setPointerCapture(e.pointerId);render();
      }else{selected=null;render();}
      return;
    }
    e.preventDefault();layer.setPointerCapture(e.pointerId);
    if(tool==='horizontal'||tool==='vertical'){
      addItem({id:id(),type:tool,a:p,b:p,color:colorInput.value});return;
    }
    if(tool==='text'){
      const value=window.prompt('Enter chart note:','');if(value&&value.trim())addItem({id:id(),type:'text',a:p,b:p,text:value.trim().slice(0,160),color:colorInput.value});return;
    }
    draft={id:id(),type:tool,a:p,b:p,color:colorInput.value};
    if(tool==='brush')draft.points=[p];
    render();
  });
  layer.addEventListener('pointermove',e=>{
    const q=localXY(e);
    if(dragging){
      const d=items.find(x=>x.id===dragging.id);if(!d)return;
      moveDrawing(d,q.x-dragging.last.x,q.y-dragging.last.y);dragging.last=q;render();return;
    }
    if(!draft)return;
    const p=pointAt(q.x,q.y);if(!p)return;
    draft.b=p;if(draft.type==='brush')draft.points.push(p);render();
  });
  function finish(){
    if(dragging){save();dragging=null;return;}
    if(!draft)return;
    const d=draft;draft=null;
    if(d.type==='brush'&&d.points.length<2)return;
    if(d.type!=='brush'&&Math.abs(d.a.time-d.b.time)<1&&Math.abs(d.a.price-d.b.price)<0.0000001)return;
    addItem(d);
  }
  layer.addEventListener('pointerup',finish);
  layer.addEventListener('pointercancel',finish);
  document.getElementById('undoDrawing').addEventListener('click',()=>{if(!undoStack.length)return;redoStack.push(clone(items));items=undoStack.pop();selected=null;save();render();});
  document.getElementById('redoDrawing').addEventListener('click',()=>{if(!redoStack.length)return;undoStack.push(clone(items));items=redoStack.pop();selected=null;save();render();});
  document.getElementById('deleteDrawing').addEventListener('click',()=>{if(!selected)return;snapshot();items=items.filter(x=>x.id!==selected);selected=null;save();render();});
  document.getElementById('clearDrawings').addEventListener('click',()=>{if(!items.length)return;if(!window.confirm('Clear all drawings for this market and timeframe?'))return;snapshot();items=[];selected=null;save();render();});
  chart.timeScale().subscribeVisibleTimeRangeChange(render);
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(render).observe(chartEl);
  const originalLoad=load;
  load=function(){loadSaved();return originalLoad.apply(this,arguments);};
  loadSaved();
  setTool('cursor');
})();
