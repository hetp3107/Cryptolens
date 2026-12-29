(function(){
  const $=id=>document.getElementById(id);
  const title=$('engineTitle'),summary=$('engineSummary'),state=$('engineState'),factors=$('engineFactors');
  if(!title||!summary||!state||!factors)return;
  let last='';
  function update(){
    const trend=($('trendValue')?.textContent||'').trim();
    const rsiText=($('rsiValue')?.textContent||'').trim();
    const volumeText=($('volumeValue')?.textContent||'').trim();
    const atrText=($('atrValue')?.textContent||'').trim();
    const rsi=Number(rsiText);
    if(!trend||trend==='Calculating…'||rsiText==='—'||!Number.isFinite(rsi))return;
    let trendLabel='Averages are close or history is limited';
    if(/above 50-period/i.test(trend))trendLabel='Shorter average is above the longer average';
    else if(/below 50-period/i.test(trend))trendLabel='Shorter average is below the longer average';
    let momentum='Middle RSI range';
    if(rsi>=70)momentum='RSI is in a higher momentum range';
    else if(rsi<=30)momentum='RSI is in a lower momentum range';
    const volume=volumeText==='—'?'Volume comparison unavailable':volumeText;
    const highMomentum=rsi>=70||rsi<=30;
    const aligned=/above 50-period|below 50-period/i.test(trend);
    let heading='Mixed / neutral context';
    let body='The available measurements do not form a strong, consistent picture. Review the individual readings and remember that indicators can lag.';
    if(aligned&&!highMomentum){heading='Trend alignment visible';body='The moving averages show a directional alignment, while RSI remains outside its extreme zones. This is a description of recent candles, not a forecast.';}
    else if(aligned&&highMomentum){heading='Trend alignment with elevated momentum';body='Moving-average alignment and an RSI extreme are both present. Momentum can persist or reverse; these readings alone cannot determine what happens next.';}
    else if(highMomentum){heading='Momentum is outside its middle range';body='RSI is at an extreme relative to its common reference bands, but that does not by itself establish a reversal or continuation.';}
    const next=[heading,body,trendLabel,momentum,volume,atrText].join('|');
    if(next===last)return;last=next;
    title.textContent=heading;summary.textContent=body;
    state.textContent='UPDATED';
    factors.replaceChildren(...[
      'Trend: '+trendLabel,
      'Momentum: '+momentum+' ('+rsi.toFixed(1)+')',
      'Volume: '+volume,
      'ATR context: '+atrText
    ].map(text=>{const el=document.createElement('span');el.textContent=text;return el;}));
  }
  const target=$('analysisUpdated');
  if(target&&typeof MutationObserver!=='undefined')new MutationObserver(update).observe(target,{childList:true,subtree:true,characterData:true});
  update();setInterval(update,1500);
})();
