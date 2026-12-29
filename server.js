const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, 'public');
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml'};
const aiRateLimits = new Map();
function cleanText(value=''){return value.replace(/<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>/g,'$1').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&#(\\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/\\s+/g,' ').trim();}
function tag(block,name){const m=block.match(new RegExp('<'+name+'(?:\\\\s[^>]*)?>([\\\\s\\\\S]*?)<\\\\/'+name+'>','i'));return m?cleanText(m[1]):'';}
async function getNews(){const feeds=[{name:'CoinDesk',url:'https://www.coindesk.com/arc/outboundfeeds/rss/'},{name:'Cointelegraph',url:'https://cointelegraph.com/rss'}];const settled=await Promise.allSettled(feeds.map(async feed=>{const response=await fetch(feed.url,{headers:{'User-Agent':'CryptoLens educational news reader/1.0'},signal:AbortSignal.timeout(9000)});if(!response.ok)throw new Error(feed.name+' returned '+response.status);const xml=await response.text();return [...xml.matchAll(/<item(?:\\s[^>]*)?>([\\s\\S]*?)<\\/item>/gi)].slice(0,12).map(match=>{const b=match[1];const link=tag(b,'link')||((b.match(/<link[^>]*href=["']([^"']+)/i)||[])[1]||'');return {title:tag(b,'title'),link,description:tag(b,'description').slice(0,220),date:tag(b,'pubDate'),source:feed.name};}).filter(x=>x.title&&/^https?:\\/\\//i.test(x.link));}));const items=settled.flatMap(x=>x.status==='fulfilled'?x.value:[]).sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0)).slice(0,16);if(!items.length)throw new Error('News feeds are temporarily unavailable');return items;}
function sendJson(res,status,payload){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(payload));}
async function readJson(req,maxBytes=8192){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>maxBytes)throw new Error('Request too large');}return JSON.parse(raw||'{}');}
async function generateAiExplanation(input){
  if(!process.env.OPENAI_API_KEY)throw Object.assign(new Error('AI provider key is not configured'),{status:503,code:'AI_NOT_CONFIGURED'});
  const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{'Authorization':'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},signal:AbortSignal.timeout(25000),body:JSON.stringify({
    model:process.env.OPENAI_MODEL||'gpt-5.5',
    instructions:'You are the educational explanation component of CryptoLens. Explain only the supplied historical/current chart measurements in plain language. Never forecast prices, assign a win probability or confidence score, recommend buying/selling/holding, provide entries/exits/stop-loss/take-profit/leverage/position sizing, or claim an edge or win rate. Clearly identify conflicting or missing data and uncertainty. Do not invent news or market facts. Keep the explanation concise with sections: Overview, What supports this reading, What is uncertain. State that indicators are descriptive and not a prediction.',
    input:'Explain these supplied chart observations for learning only. Do not make a trading recommendation. Data: '+JSON.stringify(input),
    max_output_tokens:420
  })});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Object.assign(new Error('AI provider request failed'),{status:502,code:'AI_PROVIDER_ERROR'});
  const output=(data.output||[]).flatMap(item=>item.content||[]).filter(item=>item.type==='output_text').map(item=>item.text).join('\\n').trim();
  if(!output)throw Object.assign(new Error('AI provider returned no explanation'),{status:502,code:'AI_EMPTY_RESPONSE'});
  return output.slice(0,5000);
}
http.createServer(async(req,res)=>{
const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
if(pathname==='/api/ai-status'&&req.method==='GET')return sendJson(res,200,{available:Boolean(process.env.OPENAI_API_KEY),model:process.env.OPENAI_MODEL||'gpt-5.5'});
if(pathname==='/api/ai-analysis'&&req.method==='POST'){
  const now=Date.now(),ip=(req.headers['x-forwarded-for']||'unknown').toString().split(',')[0].trim();
  const bucket=aiRateLimits.get(ip)||{start:now,count:0};if(now-bucket.start>60000){bucket.start=now;bucket.count=0;}bucket.count++;aiRateLimits.set(ip,bucket);
  if(bucket.count>5)return sendJson(res,429,{error:'Please wait before requesting another explanation.'});
  try{
    const body=await readJson(req);
    const allowedSymbols=['BTCUSDT','ETHUSDT'],allowedIntervals=['15m','1h','4h'];
    const number=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
    if(!allowedSymbols.includes(body.symbol)||!allowedIntervals.includes(body.interval)||typeof body.trend!=='string'||body.trend.length>100||!number(body.rsi,0,100)||!number(body.atr,0,100000000)||!number(body.volumeRatio,0,100000)||!number(body.close,0.00000001,1000000000))return sendJson(res,400,{error:'Invalid or incomplete chart measurements.'});
    const explanation=await generateAiExplanation({symbol:body.symbol,interval:body.interval,trend:body.trend,rsi:body.rsi,atr:body.atr,volumeRatio:body.volumeRatio,latestClose:body.close});
    return sendJson(res,200,{explanation,model:process.env.OPENAI_MODEL||'gpt-5.5'});
  }catch(error){return sendJson(res,error.status||400,{error:error.status?error.message:'Invalid request.' ,code:error.code||'BAD_REQUEST'});}
}
if(pathname==='/api/news'){try{const items=await getNews();res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=300'});return res.end(JSON.stringify({items}));}catch(error){res.writeHead(502,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});return res.end(JSON.stringify({error:'News feeds are temporarily unavailable. Please refresh later.'}));}}
const file=path.join(root,pathname==='/'?'index.html':pathname.replace(/^\\/+/,''));if(!file.startsWith(root)){res.writeHead(403);return res.end('Forbidden');}fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);return res.end('Not found');}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);});
}).listen(process.env.PORT||3000,'0.0.0.0',()=>console.log('CryptoLens listening'));
