(function(){
  const button=document.getElementById('runAiExplanation');
  const status=document.getElementById('aiExplanationStatus');
  const output=document.getElementById('aiExplanationOutput');
  if(!button||!status||!output)return;
  const $=id=>document.getElementById(id);
  async function refreshStatus(){
    try{
      const r=await fetch('/api/ai-status',{cache:'no-store'});const d=await r.json();
      if(d.available){status.textContent='AI SERVICE READY · '+d.model;button.disabled=false;}
      else{status.textContent='AI CONNECTION NEEDS SECURE SERVER KEY';button.disabled=true;}
    }catch{status.textContent='AI SERVICE STATUS UNAVAILABLE';button.disabled=true;}
  }
  button.addEventListener('click',async()=>{
    const symbol=$('symbol')?.value||'BTCUSDT';
    const interval=document.querySelector('#intervals button.active')?.dataset.interval||'15m';
    const rsi=Number($('rsiValue')?.textContent);
    const atr=Number.parseFloat(($('atrValue')?.textContent||'').replace(/[^0-9.]/g,''));
    const volumeRatio=Number.parseFloat(($('volumeValue')?.textContent||'').replace('× recent average',''));
    const close=Number(($('price')?.textContent||'').replace(/,/g,''));
    const trend=$('trendValue')?.textContent||'Unavailable';
    if(![rsi,atr,volumeRatio,close].every(Number.isFinite)){status.textContent='WAITING FOR COMPLETE CANDLE DATA';return;}
    button.disabled=true;status.textContent='GENERATING EXPLANATION…';output.textContent='The AI is reviewing the displayed measurements.';
    try{
      const response=await fetch('/api/ai-analysis',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({symbol,interval,trend,rsi,atr,volumeRatio,close})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'AI request could not be completed.');
      output.textContent=data.explanation;status.textContent='GENERATED WITH '+data.model;
    }catch(error){output.textContent=error.message;status.textContent='AI EXPLANATION UNAVAILABLE';}
    finally{button.disabled=false;refreshStatus();}
  });
  refreshStatus();
})();