const key = 'tradeledger.goals.v1';
const metrics = { pnl: 'Net P&L (USD)', count: 'Journaled trades', notes: 'Trades with notes' };
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const format = (metric, value) => metric === 'pnl' ? new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(value) : String(value);
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Johannesburg',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const timestamp = date => Date.parse(date+'T00:00:00Z');

export function progress(goal,trades,asOf) {
  const daily = new Map();
  for (const trade of trades) {
    if (trade.date < goal.start || trade.date > goal.end || trade.date > asOf) continue;
    if (goal.account && goal.account !== trade.account) continue;
    const value = goal.metric === 'pnl' ? Number(trade.pnl) : goal.metric === 'notes' ? Number(Boolean(trade.notes?.trim())) : 1;
    daily.set(trade.date,(daily.get(trade.date) || 0) + value);
  }
  let total = 0;
  const points = [...daily.keys()].sort().map(date => ({date, value: total += daily.get(date)}));
  return {total,points,percent: Math.round(total / goal.target * 100)};
}

function plot(goal,result,now) {
  const low = Math.min(0,...result.points.map(p=>p.value)), high = Math.max(goal.target,...result.points.map(p=>p.value));
  const start = timestamp(goal.start), days = Math.max(1,(timestamp(goal.end)-start)/86400000+1);
  const x = date => ((timestamp(date)-start)/86400000+1)/days*600;
  const y = value => 115-(value-low)/(high-low)*100;
  let line = 'M0 '+y(0);
  for (const p of result.points) line += ' H'+x(p.date)+' V'+y(p.value);
  if(now>=goal.start) line += ' H'+x(now<goal.end?now:goal.end);
  return '<svg viewBox="0 0 600 130" preserveAspectRatio="none" class="goal-chart" role="img" aria-label="Recorded progress versus target"><path d="M0 '+y(goal.target)+'h600" stroke="#a6c8e8" stroke-dasharray="6 5"/><path d="M0 '+y(0)+'h600" stroke="#38413f"/><path d="'+line+'" fill="none" stroke="#bde998" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>';
}

export function renderGoals(container,trades) {
  let goals = JSON.parse(localStorage.getItem(key) || '[]');
  const now = today();
  function draw() {
    container.innerHTML = '<div class="bar filters"><small style="margin:0">My journal · Johannesburg dates</small><button class="primary" id="add-goal">＋ New goal</button></div><div class="goal-list"></div>';
    const list = container.querySelector('.goal-list');
    if (!goals.length) list.innerHTML = '<div class="panel"><h2>Set your first trading goal</h2><p>Choose a net P&L target or track a trading habit, such as writing notes on 20 trades this month.</p></div>';
    for (const goal of goals) {
      const result = progress(goal,trades,now);
      const card = document.createElement('article');
      card.className = 'panel';
      const status = result.total >= goal.target ? 'Target reached' : now > goal.end ? 'Period ended' : now < goal.start ? 'Upcoming' : 'In progress';
      card.innerHTML = '<div class="bar"><h2>'+escape(goal.name)+'</h2><button>Edit goal</button></div><small>'+escape(goal.account || 'All accounts')+' · '+metrics[goal.metric]+' · '+status+'</small><div class="row"><strong>'+format(goal.metric,result.total)+' of '+format(goal.metric,goal.target)+'</strong><span>'+result.percent+'%</span></div><progress aria-label="Goal completion" max="100" value="'+Math.max(0,Math.min(100,result.percent))+'"></progress>'+plot(goal,result,now)+'<div class="axis"><span>'+escape(goal.start)+'</span><span>Dashed line · target</span><span>'+escape(goal.end)+'</span></div>';
      card.querySelector('button').onclick = () => edit(goal);
      list.append(card);
    }
    container.querySelector('#add-goal').onclick = () => edit();
  }
  function edit(goal) {
    const dialog = document.createElement('dialog');
    const accounts = [...new Set([...trades.map(t=>t.account),goal?.account].filter(Boolean))];
    dialog.innerHTML = '<form><h2>'+ (goal?'Edit goal':'New goal')+'</h2><label>Goal name<input name="title" required maxlength="90" placeholder="Monthly trading goal"></label><label>Measure<select name="metric">'+Object.entries(metrics).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('')+'</select></label><label>Target<input name="target" type="number" required></label><label>Account<select name="account"><option value="">All accounts</option>'+accounts.map(a=>'<option>'+escape(a)+'</option>').join('')+'</select></label><div class="fields"><label>Start date<input type="date" name="start" required></label><label>End date<input type="date" name="end" required></label></div><p role="alert"></p><div class="actions"><button type="button">Cancel</button><button class="primary">Save goal</button></div></form>';
    container.append(dialog);
    const form = dialog.querySelector('form'), f = form.elements;
    f.title.value = goal?.name || ''; f.metric.value = goal?.metric || 'pnl'; f.target.value = goal?.target || ''; f.account.value = goal?.account || '';
    const month=now.slice(0,7);
    f.start.value=goal?.start || month+'-01';
    f.end.value=goal?.end || new Date(Date.UTC(Number(now.slice(0,4)), Number(now.slice(5,7)),0)).toISOString().slice(0,10);
    function limits(){f.target.min=f.target.step=f.metric.value==='pnl'?'.01':'1';f.end.min=f.start.value;}
    f.metric.onchange=limits; f.start.oninput=limits; limits();
    dialog.querySelector('[type=button]').onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();
    form.onsubmit=e=>{
      e.preventDefault();
      const name=f.title.value.trim();
      if(!name){dialog.querySelector('[role=alert]').textContent='Enter a goal name.';return;}
      const item={id:goal?.id || crypto.randomUUID(),name,metric:f.metric.value,target:Number(f.target.value),start:f.start.value,end:f.end.value,account:f.account.value};
      try {
        const latest=JSON.parse(localStorage.getItem(key)||'[]');
        const next=[...latest.filter(g=>g.id!==item.id),item];
        localStorage.setItem(key,JSON.stringify(next)); goals=next;
      } catch {dialog.querySelector('[role=alert]').textContent='Could not save the goal in this browser.';return;}
      dialog.close();draw();
    };
    dialog.showModal();
  }
  draw();
}
