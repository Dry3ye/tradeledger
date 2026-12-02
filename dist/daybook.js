const prefix = 'tradeledger.daybook.v1.'
const money = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'})
const node = (tag, text, cls) => {
  const n = document.createElement(tag)
  if (text !== undefined) n.textContent = text
  if (cls) n.className = cls
  return n
}
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Johannesburg',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const dateKey = t => String(t.date || '').slice(0,10)
function formField(title, control) {
  const label = node('label', undefined, 'db-field')
  label.append(node('span',title),control)
  return label
}
function button(title, action) {
  const b = node('button',title)
  b.type = 'button'
  b.onclick = action
  return b
}
function daysAvailable(storage, trades) {
  const days = new Set(trades.map(dateKey))
  for (let i=0; i<storage.length; i++) {
    const key = storage.key(i)
    if (key?.startsWith(prefix)) days.add(key.slice(prefix.length))
  }
  return [...days].filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().reverse()
}
function closedOn(trades, day) {
  return trades.filter(t => dateKey(t) === day && t.pnl != null && String(t.pnl).trim() !== '' && Number.isFinite(Number(t.pnl)))
}
export function renderDaybook(container, personalTrades = [], openTrade) {
  let day = today()
  const root = node('div', undefined, 'db-root')
  root.append(node('style',`
    .db-root {display:grid;gap:1rem}
    .db-controls,.db-add {display:flex;align-items:end;gap:.65rem;flex-wrap:wrap}
    .db-grid {display:grid;grid-template-columns:1.15fr 1fr;gap:1rem}
    .db-field {display:grid;gap:.35rem;font-size:.92rem;font-weight:600}
    .db-root textarea {width:100%;box-sizing:border-box;resize:vertical;min-height:6rem}
    .db-root :is(textarea,input,select){color:inherit;font:inherit;max-width:100%}
    .db-check {display:flex;align-items:center;gap:.65rem;margin:.6rem 0;overflow-wrap:anywhere}
    .db-check label {flex:1;display:flex;align-items:center;gap:.6rem}
    .db-check input {width:auto}
    .db-check label:has(input:checked) span {text-decoration:line-through;opacity:.7}
    .db-add {margin:1rem 0}.db-add input{flex:1;min-width:7rem}
    .db-report {display:block;font-size:.89rem;padding:.4rem 0}
    @media(max-width:750px){.db-grid{grid-template-columns:1fr}}
  `))
  const controls = node('div', undefined, 'db-controls')
  const picker = node('input')
  picker.type = 'date'
  picker.value = day
  const history = node('select')
  controls.append(formField('Journal date',picker),formField('Saved days & trading days',history))
  const report = node('span', '', 'db-report')
  report.setAttribute('role','status')
  const content = node('div', undefined, 'db-root')
  root.append(controls,report,content)
  container.replaceChildren(root)

  function updateHistory() {
    history.replaceChildren(new Option('Choose a day',''))
    try {
      for (const d of daysAvailable(localStorage, personalTrades)) history.append(new Option(d,d))
    } catch { report.textContent = 'Browser storage is unavailable. Notes can only be kept while this page stays open.' }
    history.value = [...history.options].some(o => o.value === day) ? day : ''
  }
  const draft = new Map()
  function show() {
    picker.value = day
    updateHistory()
    let record = draft.get(day) || {plan:'',review:'',items:[]}
    if (!draft.has(day)) {
      try {
        const stored = JSON.parse(localStorage.getItem(prefix+day))
        if (stored) record = {plan:String(stored.plan||''),review:String(stored.review||''),items:Array.isArray(stored.items)?stored.items.filter(x=>x && typeof x.text === 'string'):[]}
      } catch { report.textContent = 'Stored notes could not be read for this day.' }
    }
    function save() {
      draft.set(day,record)
      try {
        localStorage.setItem(prefix+day,JSON.stringify(record))
        report.textContent = 'Saved on this device · '+day
        updateHistory()
      } catch { report.textContent = 'Could not save on this device. Keep this page open and copy your notes.' }
    }
    const grid = node('div',undefined,'db-grid')
    const left = node('section',undefined,'panel')
    const right = node('section',undefined,'panel')
    const plan = node('textarea'), review = node('textarea')
    plan.value = record.plan
    plan.placeholder = 'Key levels, news times, entry criteria, and conditions for sitting out.'
    plan.oninput = () => {record.plan = plan.value; save()}
    review.value = record.review
    review.placeholder = 'What did you follow, what changed, and what will you do differently next session?'
    review.oninput = () => {record.review = review.value; save()}
    left.append(node('h2','Session plan'),formField('Before the session',plan),formField('End-of-day review',review))
    right.append(node('h2','Execution checklist'))
    const list = node('div')
    function renderItems() {
      list.replaceChildren()
      if (!record.items.length) list.append(node('p','Add a rule you want to check for this session.'))
      for (const [index,item] of record.items.entries()) {
        const line=node('div',undefined,'db-check'), label=node('label'), check=node('input')
        check.type='checkbox'
        check.checked=Boolean(item.done)
        check.onchange=()=>{item.done=check.checked;save()}
        label.append(check,node('span',item.text))
        const remove=button('Remove',()=>{record.items.splice(index,1);save();renderItems()})
        remove.setAttribute('aria-label','Remove '+item.text)
        line.append(label,remove)
        list.append(line)
      }
    }
    const add = node('form',undefined,'db-add')
    const rule = node('input')
    rule.placeholder = 'e.g. Confirm entry after candle close'
    rule.setAttribute('aria-label','New checklist rule')
    rule.required = true
    const submit = node('button','Add rule')
    submit.type='submit'
    add.append(rule,submit)
    add.onsubmit=e=>{
      e.preventDefault()
      if (!rule.value.trim()) return
      record.items.push({text:rule.value.trim(),done:false})
      rule.value=''
      save()
      renderItems()
    }
    right.append(list,add)
    renderItems()
    grid.append(left,right)
    const results=node('section',undefined,'panel')
    const rows=closedOn(personalTrades,day)
    const sum=rows.reduce((n,t)=>n+Number(t.pnl),0)
    results.append(node('h2','Day result'),node('p',rows.length ? money.format(sum)+' net P&L · '+rows.length+' closed '+(rows.length===1?'trade':'trades') : 'No closed trades recorded for this day. Your plan and review can still be saved.'))
    for (const t of rows) {
      const line=node('div',undefined,'row')
      line.append(node('span',[t.symbol,t.setup,t.account].filter(Boolean).join(' · ')), node('strong',money.format(Number(t.pnl))))
      if (typeof openTrade==='function') line.append(button('View trade',()=>openTrade(t)))
      results.append(line)
    }
    content.replaceChildren(grid,results)
  }
  function change(date) {if(date){day=date;report.textContent='';show()}}
  picker.onchange = () => change(picker.value)
  history.onchange = () => change(history.value)
  show()
}
