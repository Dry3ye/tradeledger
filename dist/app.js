import {renderAnalytics} from './analytics.js';
import {renderReports} from './reports.js';
import {mountTransfer} from './transfer.js';
import {renderGoals} from './goals.js';
import {renderReview} from './review.js';
const $=s=>document.querySelector(s),page=$('#page'),tabs=['Overview','Trading journal','Trade review','Broker feed','Market news','Goals','Performance reports','Import & export'],icons=['▦','▤','◎','⇄','◷','◉','▥','⇅'];
const esc=s=>String(s??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const key='tradeledger.journal.v1',money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
let saved=JSON.parse(localStorage.getItem(key)||'[]'),demo=!saved.length,account='',period='all',tab=0,editing=null;
const dates=i=>new Date(Date.now()-(15-i)*86400000).toISOString().slice(0,10);
const sample=[85,116,-62,98,-44,173,54,-35,124,86,-52,138,95,-43,110,132].map((p,i)=>({id:'sample'+i,symbol:['XAUUSD','GBPUSD','EURUSD'][i%3],session:i%2?'New York':'London',account:'Practice USD',setup:['ICT reversal','London ORB','Level retest'][i%3],direction:i%3?'Long':'Short',pnl:p,date:dates(i),mistake:p<0?'Early entry':'',notes:'Illustrative trade.'}));
function trades(){return (demo?sample:saved).filter(t=>!account||t.account===account).sort((a,b)=>a.date.localeCompare(b.date))}
function table(ts){return '<table><thead><tr>'+['Date','Market','Side','Setup','Net P&L',''].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+ts.slice().reverse().map(t=>'<tr><td>'+esc(t.date)+'</td><td><b>'+esc(t.symbol)+'</b></td><td><span class="tag '+(t.direction==='Short'?'short':'')+'">'+esc(t.direction)+'</span></td><td>'+esc(t.setup)+'</td><td class="'+(t.pnl<0?'loss':'green')+'">'+money(t.pnl)+'</td><td><button data-edit="'+esc(t.id)+'">'+(demo?'View':'Edit')+'</button></td></tr>').join('')+'</tbody></table>'+(ts.length?'':'<p>Log a closed trade to start your journal.</p>')}
function draw(){
  const order=[0,1,6,2,5,3,4,7];
  document.querySelector('nav').innerHTML=order.map(i=>'<button data-tab="'+i+'" class="'+(tab===i?'active':'')+'"><i>'+icons[i]+'</i>'+tabs[i]+'</button>').join('');
  $('#crumb').textContent=tabs[tab];
  const descriptions=['Daily results and trading activity.','Record the thesis, execution and outcome of each trade.','Review the decisions behind your results.','Monitor positions across connected accounts.','Economic releases and market headlines.','Track targets against your journal.','Compare results across markets, setups and sessions.','Transfer closed trades using a CSV file.'];
  page.innerHTML='<div class="bar"><div><h1>'+ (tab===0?'Performance overview':tabs[tab])+'</h1><p>'+descriptions[tab]+'</p></div>'+(tab<2?'<button class="primary" id="new">＋ Log trade</button>':'')+'</div><div id="content"></div>';
  const box=$('#content');
  if(tab===5){renderGoals(box,saved);return;}
  if(tab===7){mountTransfer(box,saved,rows=>{
    const next=saved.concat(rows);
    localStorage.setItem(key,JSON.stringify(next));saved=next;demo=false;account='';period='all';tab=1;draw();
  });return;}
  if(tab===3||tab===4){window.TradingProviders[tab===3?'mountFeed':'mountNews'](box);return;}
  const accounts=[...new Set((demo?sample:saved).map(t=>t.account))];
  box.innerHTML='<div class="filters"><select aria-label="Journal source" id="mode"><option value="demo">Demo journal</option><option value="own">My journal</option></select><select aria-label="Account" id="acct"><option value="">All accounts</option>'+accounts.map(a=>'<option>'+esc(a)+'</option>').join('')+'</select><select aria-label="Date range" id="period"><option value="all">All dates</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select><small>USD reporting</small></div><div id="data"></div>';
  $('#mode').value=demo?'demo':'own';$('#acct').value=account;$('#period').value=period;
  $('#mode').onchange=e=>{demo=e.target.value==='demo';account='';draw()};
  $('#acct').onchange=e=>{account=e.target.value;draw()};$('#period').onchange=e=>{period=e.target.value;draw()};
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Johannesburg',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const start=period==='all'?'':new Date(Date.parse(today)-(Number(period)-1)*86400000).toISOString().slice(0,10);
  const ts=trades().filter(t=>!start||(t.date>=start&&t.date<=today));
  if(tab===0)renderAnalytics($('#data'),ts,form);
  if(tab===1)$('#data').innerHTML='<div class="panel">'+table(ts)+'</div>';
  if(tab===2)renderReview($('#data'),ts);
  if(tab===6)renderReports($('#data'),ts);
}
document.body.addEventListener('click',e=>{let b=e.target.closest('button');if(!b)return;if(b.dataset.tab!==undefined||b.id==='all'){tab=b.id==='all'?1:Number(b.dataset.tab);draw()}if(b.id==='new'||b.dataset.edit)form(trades().find(t=>t.id===b.dataset.edit))});
function form(t){editing=t?.id;const f=$('#entry');let defs=[['date','Close date','date'],['symbol','Market','text'],['direction','Direction',['Long','Short']],['account','Account','text'],['session','Session',['London','New York','Asia','Other']],['setup','Setup','text'],['pnl','Realized net P&L (USD)','number'],['entry','Entry price (optional)','number'],['stop','Stop price (optional)','number'],['target','Target price (optional)','number'],['mistake','Mistake tag (optional)','text']];$('.fields').innerHTML=defs.map(([n,l,type])=>'<label>'+l+(Array.isArray(type)?'<select name="'+n+'">'+type.map(v=>'<option>'+v+'</option>').join('')+'</select>':'<input name="'+n+'" type="'+type+'" '+(n==='pnl'?'step=".01" ':type==='number'?'step="any" min="0" ':'')+(['mistake','entry','stop','target'].includes(n)?'':'required')+'>')+'</label>').join('');for(const [n] of defs)if(t)f.elements[n].value=t[n]??'';if(!t)f.elements.date.value=new Date().toISOString().slice(0,10);f.elements.notes.value=t?.notes||'';f.querySelector('.primary').hidden=!!t&&demo;$('dialog').showModal()}
$('#cancel').onclick=()=>$('dialog').close();$('#entry').onsubmit=e=>{e.preventDefault();if(demo&&editing)return;let t=Object.fromEntries(new FormData(e.target));t.pnl=Number(t.pnl);t.id=editing||crypto.randomUUID();let next=saved.filter(x=>x.id!==t.id).concat(t);try{localStorage.setItem(key,JSON.stringify(next))}catch{alert('Browser storage is full or unavailable. Your entry is still open.');return}saved=next;demo=false;account='';$('dialog').close();draw()};draw();
$('#today').textContent=new Intl.DateTimeFormat('en-ZA',{timeZone:'Africa/Johannesburg',weekday:'short',day:'numeric',month:'long',year:'numeric'}).format(new Date());
