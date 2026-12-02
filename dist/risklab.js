function number(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return NaN;
  return Number(value);
}

const ranges = ['Below −1R', '−1R to below 0R', 'Breakeven (0R)', 'Above 0R to below 1R', '1R to below 2R', '2R or higher'];
function bucket(r) {
  if (r < -1) return 0;
  if (r < 0) return 1;
  if (r === 0) return 2;
  if (r < 1) return 3;
  return r < 2 ? 4 : 5;
}

function summarize(trades) {
  const bins = ranges.map(()=>0), setups=new Map(), multiples=[];
  let missingRisk=0, missingOutcome=0;
  for (const trade of trades) {
    const risk=number(trade.riskUsd), pnl=number(trade.pnl), r=pnl/risk;
    if (!Number.isFinite(risk) || risk<=0) { missingRisk++; continue; }
    if (!Number.isFinite(pnl) || !Number.isFinite(r)) { missingOutcome++; continue; }
    const label=String(trade.setup || 'Unspecified');
    const group=setups.get(label) || {name:label, count:0, sum:0, wins:0};
    group.count++; group.sum+=r; if(r>0)group.wins++;
    setups.set(label,group); bins[bucket(r)]++; multiples.push(r);
  }
  multiples.sort((a,b)=>a-b);
  const n=multiples.length, middle=Math.floor(n/2);
  const avg=n ? multiples.reduce((sum,r)=>sum+r/n,0) : null;
  const median=n ? (n%2?multiples[middle]:multiples[middle-1]/2+multiples[middle]/2) : null;
  return {bins,groups:[...setups.values()].sort((a,b)=>b.count-a.count || a.name.localeCompare(b.name)),n,avg,median,missingRisk,missingOutcome};
}

const escape = value => String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const displayR = r => r === null || !Number.isFinite(r) ? '—' : (r>0?'+':'')+r.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+'R';

export function renderRiskLab(container,trades=[]) {
  const {bins,groups,n,avg,median,missingRisk,missingOutcome}=summarize(trades);
  const coverage=trades.length?Math.round(100*n/trades.length):0;
  const cards=[
    ['Average realized R',displayR(avg),'Mean result per measured trade'],
    ['Median realized R',displayR(median),'Middle result after sorting'],
    ['Losses beyond 1R',String(bins[0]),'Realized loss exceeded initial risk'],
    ['Risk coverage',n+' / '+trades.length,coverage+'% of selected trades measured']
  ];
  const table=groups.length?'<table><thead><tr><th>Setup</th><th>Measured trades</th><th>Mean R</th><th>Win rate</th></tr></thead><tbody>'+groups.map(g=>'<tr><td>'+escape(g.name)+'</td><td>'+g.count+'</td><td>'+displayR(g.sum/g.count)+'</td><td>'+Math.round(100*g.wins/g.count)+'%</td></tr>').join('')+'</tbody></table>':'<p>Record initial risk and realized P&amp;L on a closed trade to compare setups.</p>';
  container.innerHTML='<div class="cards">'+cards.map(([title,val,detail])=>'<div class="card"><span>'+title+'</span><strong>'+val+'</strong><small>'+detail+'</small></div>').join('')+'</div>'+
    '<div class="panels"><section class="panel"><h2>Outcome distribution</h2><p>Trade counts by realized risk multiple.</p>'+
    ranges.map((label,i)=>'<div class="row"><span>'+label+'</span><b>'+bins[i]+'</b></div><div class="track"><b style="width:'+(n?100*bins[i]/n:0)+'%;background:'+['#ee9992','#ddad9d','#a4acba','#9ecbd7','#8ccab4','#a2e4c1'][i]+'"></b></div>').join('')+'</section>'+
    '<section class="panel"><h2>How to read R</h2><p>Realized R divides a trade’s net P&amp;L by the dollars you planned to risk at entry. A $75 net profit on $50 of initial risk is +1.50R.</p><p>Enter initial risk in USD when logging the trade. Breakeven trades count as 0R. Compare setup averages alongside their sample sizes.</p><h2>Coverage</h2><p>'+missingRisk+' trades lack a valid positive initial risk. '+missingOutcome+' further trades lack a usable net outcome.</p></section></div>'+
    '<section class="panel"><h2>Risk-adjusted results by setup</h2>'+table+'</section>';
}
