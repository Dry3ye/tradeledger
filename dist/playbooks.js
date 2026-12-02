const key = 'tradeledger.playbooks.v1';
const esc = x => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usd = n => n.toLocaleString('en-US',{style:'currency',currency:'USD'});
const starter = {id:'reentry',name:'Post-TP re-entry',rules:['I identified a fresh entry trigger.','I recorded the invalidation level before entry.','I measured the remaining upside or downside to target.']};
export function renderPlaybooks(box,trades){
  let state=JSON.parse(localStorage.getItem(key)||'null')||{plans:[starter],reviews:{}};
  let selected=state.plans[0]?.id,tradeId='';
  function save(next){try{localStorage.setItem(key,JSON.stringify(next));state=next;return true}catch{alert('Could not save in this browser.');return false}}
  function draw(){
    const plan=state.plans.find(p=>p.id===selected);
    const reviews=trades.map(t=>({trade:t,review:state.reviews[t.id]})).filter(x=>x.review?.planId===selected);
    const cohorts=[['All rules followed',true],['One or more missed',false]];
    const summary=cohorts.map(([label,all])=>{
      const group=reviews.filter(x=>x.review.answers.every(Boolean)===all);
      return '<div class="card"><span>'+label+'</span><strong>'+usd(group.reduce((s,x)=>s+Number(x.trade.pnl),0))+'</strong><small>'+group.length+' reviewed trades · net P&L</small></div>';
    }).join('');
    box.innerHTML='<div class="filters"><label>Playbook<select id="play-select">'+state.plans.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select></label><button id="play-new">Create playbook</button></div><div class="panels">'+summary+'</div><div class="panel"><h2>'+esc(plan.name)+'</h2><ol>'+plan.rules.map(r=>'<li>'+esc(r)+'</li>').join('')+'</ol><label>Review a closed trade<select id="play-trade"><option value="">Choose from My journal</option>'+trades.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(t=>'<option value="'+esc(t.id)+'">'+esc(t.date+' · '+t.account+' · '+t.symbol+' · '+t.setup+' · '+usd(Number(t.pnl)))+'</option>').join('')+'</select></label><div id="rule-input"></div></div>';
    const pick=box.querySelector('#play-select');pick.value=selected;pick.onchange=()=>{selected=pick.value;tradeId='';draw()};
    box.querySelector('#play-new').onclick=create;
    const trade=box.querySelector('#play-trade');trade.value=tradeId;trade.onchange=()=>{tradeId=trade.value;draw()};
    if(!tradeId)return;
    const prior=state.reviews[tradeId];
    const same=prior?.planId===selected;
    const area=box.querySelector('#rule-input');
    area.innerHTML='<form><h3>Execution checklist</h3>'+plan.rules.map((r,i)=>'<label>'+esc(r)+'<select required><option value="">Choose outcome</option><option value="yes">Followed</option><option value="no">Missed</option></select></label>').join('')+'<p>'+(prior&&!same?'Saving replaces the previous playbook assessment for this trade.':'Assess each rule from your execution notes.')+'</p><button class="primary">Save assessment</button></form>';
    const inputs=[...area.querySelectorAll('select')];if(same)inputs.forEach((s,i)=>s.value=prior.answers[i]?'yes':'no');
    area.querySelector('form').onsubmit=e=>{e.preventDefault();if(save({...state,reviews:{...state.reviews,[tradeId]:{planId:selected,answers:inputs.map(s=>s.value==='yes')}}})){draw();box.querySelector('#rule-input').insertAdjacentHTML('afterbegin','<p role="status">Assessment saved.</p>')}};
  }
  function create(){
    const dialog=document.createElement('dialog');
    dialog.innerHTML='<form><h2>Create playbook</h2><label>Name<input name="title" required maxlength="80"></label><label>Rules, one per line<textarea name="rules" rows="5" required></textarea></label><div class="actions"><button type="button">Cancel</button><button class="primary">Create</button></div></form>';
    box.append(dialog);dialog.onclose=()=>dialog.remove();dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.querySelector('form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),name=f.get('title').trim(),rules=[...new Set(f.get('rules').split('\n').map(r=>r.trim()).filter(Boolean))];if(!name||!rules.length){alert('Enter a name and at least one rule.');return}const id=crypto.randomUUID();if(save({...state,plans:[...state.plans,{id,name,rules}]})){selected=id;tradeId='';dialog.close();draw()}};
    dialog.showModal();
  }
  draw();
}
