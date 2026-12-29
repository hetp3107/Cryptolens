(()=> {
  const button=document.getElementById('toggleChartAnalysis');
  const chartCard=document.querySelector('.chartcard');
  const analysis=document.querySelector('.analysis');
  const education=document.querySelector('.education-library');
  if(!button||!chartCard||!analysis||!education)return;
  const panel=document.createElement('section');
  panel.id='chartAnalysisPanel';
  panel.className='chart-analysis-panel';
  panel.hidden=true;
  panel.setAttribute('aria-label','Educational chart analysis');
  const heading=document.createElement('div');
  heading.className='chart-analysis-panel-heading';
  const copy=document.createElement('div');
  copy.innerHTML='<p class="eyebrow">CHART STUDY</p><h2>Educational chart analysis</h2><p>Read the current chart measurements and learn what each concept means.</p>';
  heading.append(copy);
  panel.append(heading,analysis,education);
  chartCard.append(panel);
  const style=document.createElement('style');
  style.textContent=`
    .chart-analysis-panel{margin-top:14px;padding:16px;border:1px solid #36556a;border-radius:12px;background:linear-gradient(145deg,#101e2d,#0a1421)}
    .chart-analysis-panel[hidden]{display:none}
    .chart-analysis-panel-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:3px 4px 8px}
    .chart-analysis-panel-heading h2{font-size:20px;margin:4px 0}
    .chart-analysis-panel-heading p:not(.eyebrow){font-size:12px;color:var(--muted);line-height:1.5;margin:4px 0}
    .chart-analysis-panel .analysis,.chart-analysis-panel .education-library{margin:10px 0 0;box-shadow:none}
    #toggleChartAnalysis[aria-expanded="true"]{color:var(--cyan);border-color:var(--cyan);background:#1a3040}
    @media(max-width:700px){.chart-analysis-panel{padding:10px}.chart-analysis-panel-heading h2{font-size:18px}}
  `;
  document.head.append(style);
  button.addEventListener('click',()=>{
    const opening=panel.hidden;
    panel.hidden=!opening;
    button.setAttribute('aria-expanded',String(opening));
    button.textContent=opening?'Hide analysis':'Analyse';
    if(opening){
      panel.scrollIntoView({behavior:'smooth',block:'start'});
      panel.setAttribute('tabindex','-1');
      panel.focus({preventScroll:true});
    }
  });
})();