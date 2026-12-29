(()=> {
  const section = document.createElement('section');
  section.className = 'education-library';
  section.id = 'learnChartBasics';
  section.setAttribute('aria-labelledby', 'educationTitle');
  section.innerHTML = `
    <div class="education-heading">
      <div><p class="eyebrow">LEARNING LIBRARY</p><h2 id="educationTitle">Understand the chart</h2>
      <p>Plain-language explanations of the concepts shown in the chart and educational analysis panel.</p></div>
    </div>
    <div class="education-grid">
      <article><span>01 · PRICE STRUCTURE</span><h3>Trend</h3><p>An upward trend generally forms higher swing highs and higher swing lows. A downward trend forms lower swing highs and lower swing lows. Sideways movement stays within a broad range. These describe past price structure, not what comes next.</p></article>
      <article><span>02 · CANDLE BASICS</span><h3>Candlestick anatomy</h3><p>The candle body shows the difference between its open and close. The upper and lower wicks show the highest and lowest traded prices during that interval. A candle's colour alone is not enough to interpret the wider chart.</p></article>
      <article><span>03 · MOMENTUM</span><h3>RSI · 14</h3><p>RSI is a momentum oscillator scaled from 0 to 100. Readings near commonly used 70 and 30 reference bands are sometimes called higher and lower momentum zones. They do not guarantee a reversal.</p></article>
      <article><span>04 · VOLATILITY</span><h3>ATR · 14</h3><p>Average True Range estimates the average size of recent price ranges. A larger ATR means recent candles have covered more price distance; it does not indicate whether price will rise or fall.</p></article>
      <article><span>05 · PARTICIPATION</span><h3>Volume</h3><p>Volume measures how much of an asset traded during an interval. Comparing current volume with a recent average provides context, but volume does not reveal the intentions of buyers or sellers.</p></article>
      <article><span>06 · CHART LEVELS</span><h3>Support and resistance</h3><p>Support is an area where price previously found buying interest; resistance is an area where it previously met selling interest. They are zones of historical interaction, not guaranteed barriers.</p></article>
    </div>
    <div class="education-glossary"><h3>Quick glossary</h3><dl>
      <div><dt>Timeframe</dt><dd>The duration represented by one candle, such as 15 minutes or 1 hour.</dd></div>
      <div><dt>Moving average</dt><dd>An average of past prices used to smooth short-term fluctuations.</dd></div>
      <div><dt>Wick</dt><dd>The thin line above or below a candle body, showing the interval's price extremes.</dd></div>
      <div><dt>Gap or missing candle</dt><dd>A period with unavailable or incomplete data. Indicators should not be treated as complete until the required history has loaded.</dd></div>
    </dl></div>
    <p class="education-disclaimer">Educational material only. Market patterns and indicators are uncertain, can lag, and should not be treated as predictions or instructions to trade.</p>`;
  const style = document.createElement('style');
  style.textContent = `
    .education-library{margin-top:18px;padding:22px;background:linear-gradient(145deg,#121d2d,#0d1522);border:1px solid var(--line);border-radius:14px}
    .education-heading h2{margin:5px 0;font-size:22px}.education-heading p:not(.eyebrow){color:var(--muted);font-size:13px;line-height:1.6;max-width:760px}
    .education-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px;margin-top:15px}
    .education-grid article{padding:15px;border:1px solid var(--line);border-radius:10px;background:#101827}
    .education-grid article span{color:var(--cyan);font-size:9px;letter-spacing:1px;font-weight:750}
    .education-grid h3{font-size:15px;margin:8px 0}.education-grid p,.education-glossary dd,.education-disclaimer{color:var(--muted);font-size:12px;line-height:1.65;margin:0}
    .education-glossary{margin-top:14px;padding:15px;border:1px solid var(--line);border-radius:10px;background:#101827}
    .education-glossary h3{font-size:14px;margin:0 0 10px}.education-glossary dl{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0}
    .education-glossary dl div{min-width:0}.education-glossary dt{font-size:11px;font-weight:750;color:var(--text);margin-bottom:3px}
    .education-disclaimer{margin-top:12px}
    @media(max-width:700px){.education-library{padding:15px}.education-grid,.education-glossary dl{grid-template-columns:1fr}}
  `;
  document.head.append(style);
  const anchor = document.getElementById('cryptoNews');
  if(anchor) anchor.before(section);
  else document.querySelector('main')?.append(section);
})();