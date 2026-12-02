const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usd=v=>v.toLocaleString('en-US',{style:'currency',currency:'USD'});
const fields={account:'Account',symbol:'Market',direction:'Side',setup:'Setup',session:'Session',mistake:'Mistake tag'};
const presetKey='tradeledger.explorer.presets.v1';
const sortedKeys=['date','symbol','direction','session','setup','account','pnl'];
export function selectTrades(trades,f,sort='date',desc=true){
  const query=(f.query||'').trim().toLowerCase();
  const hits=trades.filter(t=>{
    if(Object.keys(fields).some(k=>f[k]&&t[k]!==f[k]))return false;
    if((f.from&&t.date<f.from)||(f.to&&t.date>f.to))return false;
    if(f.outcome&&f.outcome!==(t.pnl>0?'Win':t.pnl<0?'Loss':'Flat'))return false;
    return !query||[t.notes,t.symbol,t.setup,t.mistake,t.account,t.session].some(v=>String(v??'').toLowerCase().includes(query));
  });
  return hits.sort((a,b)=>(desc?-1:1)*(sort==='pnl'?a.pnl-b.pnl:String(a[sort]??'').localeCompare(String(b[sort]??''))));
}
function load(){try{const p=JSON.parse(localStorage.getItem(presetKey)||'[]');return Array.isArray(p)?p:[]}catch{return []}}
export function renderExplorer(container,trades,openTrade){
  let sort='date',desc=true,hits=[],presets=load();
  const option=v=>'<option value="'+escape(v)+'">'+escape(v)+'</option>';
  container.innerHTML='<div class="panel"><h2>Trade explorer</h2><form data-filters><label>Search journal<input name="query" type="search" placeholder="Search notes, markets and setups"></label><details><summary>Filters and presets</summary><div class="fields">'+Object.entries({...fields,outcome:'Outcome'}).map(([k,l])=>'<label>'+l+'<select name="'+k+'"><option value="">All</option>'+(k==='outcome'?['Win','Loss','Flat']:[...new Set(trades.map(t=>t[k]).filter(Boolean))].sort()).map(option).join('')+'</select></label>').join('')+'<label>From<input type="date" name="from"></label><label>Through<input type="date" name="to"></label></div><div class="filters"><label>Preset name<input maxlength="60" data-name></label><button type="button" data-save>Save preset</button><label>Saved filters<select data-presets></select></label><button type="button" data-remove>Delete preset</button></div></details><button type="reset">Clear filters</button></form><p aria-live="polite" data-status></p><div data-results></div></div>';
  const q=s=>container.querySelector(s),form=q('form'),picker=q('[data-presets]'),status=q('[data-status]');
  const values=()=>Object.fromEntries(new FormData(form));
  function options(){picker.innerHTML='<option value="">Choose preset</option>'+presets.map(p=>option(p.name)).join('')}
  function refresh(){
    const f=values();hits=selectTrades(trades,f,sort,desc);
    const wins=hits.filter(t=>t.pnl>0).length,net=hits.reduce((s,t)=>s+t.pnl,0);
    q('[data-results]').innerHTML='<p>'+hits.length+' of '+trades.length+' trades · Net '+usd(net)+' · Win rate '+(hits.length?(wins/hits.length*100).toFixed(1)+'%':'—')+'</p><div style="overflow:auto"><table><thead><tr>'+sortedKeys.map(k=>'<th aria-sort="'+(sort===k?(desc?'descending':'ascending'):'none')+'"><button type="button" data-sort="'+k+'">'+(fields[k]||({date:'Date',pnl:'Net P&L'})[k])+(k===sort?(desc?' ▾':' ▴'):'')+'</button></th>').join('')+'<th>Trade</th></tr></thead><tbody>'+hits.map((t,i)=>'<tr>'+sortedKeys.map(k=>'<td>'+escape(k==='pnl'?usd(t.pnl):t[k])+'</td>').join('')+'<td><button data-row="'+i+'">View</button></td></tr>').join('')+'</tbody></table></div>'+(hits.length?'':'<p>No trades match these filters.</p>');
  }
  function persist(next){try{localStorage.setItem(presetKey,JSON.stringify(next));presets=next;options();return true}catch{status.textContent='Unable to save presets in this browser.';return false}}
  form.onsubmit=e=>e.preventDefault();
  form.oninput=e=>{if(e.target.name){picker.value='';status.textContent='';refresh()}};
  form.onreset=()=>{setTimeout(()=>{sort='date';desc=true;status.textContent='';refresh()},0)};
  q('[data-save]').onclick=()=>{const name=q('[data-name]').value.trim();if(!name){status.textContent='Enter a preset name.';return}if(persist([...load().filter(p=>p.name!==name),{name,filters:values(),sort,desc}])){picker.value=name;status.textContent='Preset saved.'}};
  picker.onchange=()=>{const p=presets.find(x=>x.name===picker.value);if(!p)return;
    for(const k of Object.keys(values())){const control=form.elements[k],v=p.filters?.[k]||'';if(v&&control.tagName==='SELECT'&&![...control.options].some(o=>o.value===v))control.add(new Option(v,v));control.value=v}
    q('[data-name]').value=p.name;sort=sortedKeys.includes(p.sort)?p.sort:'date';desc=!!p.desc;refresh()};
  q('[data-remove]').onclick=()=>{if(picker.value&&persist(load().filter(p=>p.name!==picker.value))){q('[data-name]').value='';status.textContent='Preset removed.'}};
  q('[data-results]').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.sort){desc=b.dataset.sort===sort?!desc:['pnl','date'].includes(b.dataset.sort);sort=b.dataset.sort;refresh()}else if(b.dataset.row!==undefined)openTrade(hits[Number(b.dataset.row)])};
  options();refresh();
}
