const usd=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n);
const dateLabel=s=>new Date(s+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const esc=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
function ring(label,values){
  const total=values.length, wins=values.filter(v=>v>0).length, losses=values.filter(v=>v<0).length;
  const pct=total?100*wins/total:0,neg=total?100*losses/total:0;
  return '<div class="an-ring-row"><div class="an-ring" style="background:conic-gradient(#65dbc0 0 '+pct+'%,#e69899 '+pct+'% '+(pct+neg)+'%,#454d59 0)"><b>'+(total?Math.round(pct)+'%':'—')+'</b></div><div><strong>'+label+'</strong><small>'+wins+' won · '+losses+' lost · '+(total-wins-losses)+' flat</small></div></div>';
}
function graph(days,daily){
  if(!days.length)return '<p>Log a trade to see your P&L history.</p>';
  let sum=0;
  const values=days.map(d=>daily?d.pnl:sum+=d.pnl);
  const baseline=daily?values:[0,...values];
  const max=Math.max(1,...baseline),min=Math.min(0,...baseline);
  const y=v=>20+(max-v)/(max-min)*145;
  const x=i=>14+i*564/Math.max(1,baseline.length-1);
  const points=baseline.map((v,i)=>x(i)+','+y(v)).join(' ');
  let shapes;
  if(daily)shapes=values.map((v,i)=>'<rect x="'+(values.length===1?292:x(i)-Math.min(6,90/values.length))+'" y="'+Math.min(y(v),y(0))+'" width="'+Math.min(12,180/values.length)+'" height="'+Math.max(1,Math.abs(y(0)-y(v)))+'" fill="'+(v<0?'#e69899':'#65dbc0')+'"><title>'+days[i].date+' · '+usd(v)+'</title></rect>').join('');
  else shapes='<polygon points="14,'+y(0)+' '+points+' 578,'+y(0)+'" fill="url(#an-glow)"/><polyline points="'+points+'" fill="none" stroke="#69e2c4" stroke-width="2.5" vector-effect="non-scaling-stroke"/>'+baseline.slice(1).map((v,i)=>'<circle cx="'+x(i+1)+'" cy="'+y(v)+'" r="4" fill="#77e7d0"><title>'+days[i].date+' · '+usd(v)+'</title></circle>').join('');
  return '<div class="an-plot"><div class="an-ticks"><span>'+usd(max)+'</span><span>'+usd(min)+'</span></div><svg viewBox="0 0 592 182" preserveAspectRatio="none" role="img" aria-label="'+(daily?'Daily':'Cumulative')+' net P&L"><defs><linearGradient id="an-glow" x2="0" y2="1"><stop stop-color="#46d7b7" stop-opacity=".44"/><stop offset="1" stop-color="#46d7b7" stop-opacity=".02"/></linearGradient></defs>'+[20,56,92,128,165].map(y=>'<path d="M0 '+y+'h592" stroke="#38404a" stroke-dasharray="2 6"/>').join('')+shapes+'</svg></div><div class="axis an-axis"><span>'+dateLabel(days[0].date)+'</span><span>'+dateLabel(days.at(-1).date)+'</span></div>';
}
export function renderAnalytics(container,trades,openTrade){
  const grouped=new Map(),values=trades.map(t=>Number(t.pnl));
  trades.forEach((t,i)=>{if(!grouped.has(t.date))grouped.set(t.date,{date:t.date,pnl:0,trades:[]});const d=grouped.get(t.date);d.pnl+=values[i];d.trades.push(t)});
  const days=[...grouped.values()].sort((a,b)=>a.date.localeCompare(b.date));
  const net=values.reduce((a,b)=>a+b,0),w=values.filter(v=>v>0),l=values.filter(v=>v<0),gross=w.reduce((a,b)=>a+b,0),lost=-l.reduce((a,b)=>a+b,0);
  let month=(days.at(-1)?.date||new Date().toISOString()).slice(0,7),selected='',daily=false;
  const cards=[['Net realized P&L',usd(net),trades.length+' closed trades',net],['Profit factor',lost?(gross/lost).toFixed(2):'—','Gross wins / gross losses',0],['Average win',w.length?usd(gross/w.length):'—',w.length+' winning trades',1],['Average loss',l.length?usd(-lost/l.length):'—',l.length+' losing trades',-1]];
  container.innerHTML='<div class="an-desk"><div class="an-cards">'+cards.map(([k,v,s,sign])=>'<div class="an-panel"><small>'+k+'</small><strong class="'+(sign>0?'an-up':sign<0?'an-down':'')+'">'+v+'</strong><small>'+s+'</small></div>').join('')+'</div><div class="an-top"><article class="an-panel"><div class="an-head"><h2>Performance curve</h2><div class="an-switch"><button data-mode="0">Cumulative</button><button data-mode="1">Daily</button></div></div><div class="an-graph"></div></article><article class="an-panel"><h2>Win distribution</h2>'+ring('By trade',values)+ring('By trading day',days.map(d=>d.pnl))+'</article></div><article class="an-panel"><div class="an-head"><h2>P&L calendar</h2><div class="an-month"><button aria-label="Previous month" data-month="-1">‹</button><b></b><button aria-label="Next month" data-month="1">›</button></div></div><div class="an-calendar"></div><div class="an-detail"></div></article></div>';
  const q=s=>container.querySelector(s);
  function paintGraph(){q('.an-graph').innerHTML=graph(days,daily);container.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(Boolean(+b.dataset.mode)===daily)))}
  function calendar(){
    const first=new Date(month+'-01T00:00:00Z'),count=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
    q('.an-month b').textContent=first.toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
    let html=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(s=>'<small>'+s+'</small>').join('')+'<span></span>'.repeat((first.getUTCDay()+6)%7);
    for(let i=1;i<=count;i++){const date=month+'-'+String(i).padStart(2,'0'),d=grouped.get(date);
      html+='<button data-day="'+date+'" aria-label="'+date+(d?', '+usd(d.pnl):', no trades')+'" class="'+(d?d.pnl<0?'an-red':d.pnl>0?'an-teal':'an-flat':'')+'" aria-pressed="'+(date===selected)+'"><span>'+i+'</span>'+(d?'<b>'+usd(d.pnl)+'</b><small>'+d.trades.length+' trade'+(d.trades.length===1?'':'s')+'</small>':'')+'</button>';
    }
    q('.an-calendar').innerHTML=html;
    const rows=grouped.get(selected)?.trades||[];
    q('.an-detail').innerHTML=selected?'<h3>'+dateLabel(selected)+'</h3>'+(rows.length?rows.map((t,i)=>'<button data-index="'+i+'">'+esc(t.symbol)+' · '+esc(t.setup)+' · '+usd(t.pnl)+'</button>').join(''):'<p>No closed trades on this day.</p>'):'';
  }
  q('.an-desk').onclick=e=>{const b=e.target.closest('button');if(!b)return;
    if(b.dataset.mode!==undefined){daily=Boolean(+b.dataset.mode);paintGraph()}
    if(b.dataset.month){const d=new Date(month+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+Number(b.dataset.month));month=d.toISOString().slice(0,7);selected='';calendar()}
    if(b.dataset.day){selected=b.dataset.day;calendar()}
    if(b.dataset.index!==undefined)openTrade(grouped.get(selected).trades[Number(b.dataset.index)]);
  };
  paintGraph();calendar();
}
